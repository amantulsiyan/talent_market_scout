"""Telegram bot: the same graph as the web app, driven from a chat.

Telegram POSTs each update to /api/telegram. We reply 200 at once and do the work in a
background task, because Telegram re-sends updates that take too long to acknowledge.

  message "Engineer, Texas"  -> start a run on thread tg-<chat>-<id>, plan review skipped
  graph pauses to clarify    -> one question at a time, with an inline button per option
  button tap or typed reply  -> record the answer; after the last one, Command(resume=answers)
  run finishes               -> short summary, plus brief.md and brief.json as files

Chat state (which run, which question) lives in memory: a restart forgets a half-answered
question, but the run itself is in the checkpointer.
"""
import json
import threading
import time
import uuid

import httpx
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Request
from langgraph.types import Command

from scout import config

router = APIRouter()
_URL = "https://api.telegram.org/bot{token}/{method}"
_chats: dict[int, dict] = {}  # chat_id -> {thread, busy, questions, answers, index}
_lock = threading.Lock()

HELP = ("Send a role and a location, e.g. \"Data Analyst, Bangalore\".\n"
        "I read recent job postings and reply with demand, pay, skills and a hiring outlook. "
        "If the request is vague I'll ask a question or two first. A brief takes about 30 seconds.")

STEP = {"intake": "Read request", "assess_clarity": "Check clarity", "clarify": "Clarified",
        "plan_search": "Plan search", "approve_plan": "Plan approved", "fetch_postings": "Fetch postings",
        "dedupe_filter": "Dedupe & filter", "broaden": "Broaden search", "compute_stats": "Compute stats",
        "analyse_batch": "Extract skills", "merge_skills": "Merge skills", "write_brief": "Write brief",
        "render": "Render"}


def tg(method: str, files: dict | None = None, **params):
    """Call the Bot API. Never raises: a failed message must not kill the run."""
    try:
        r = httpx.post(_URL.format(token=config.TELEGRAM_BOT_TOKEN, method=method),
                       data=params if files else None, json=None if files else params,
                       files=files, timeout=30)
        return r.json().get("result")
    except (httpx.HTTPError, ValueError):
        return None


def say(chat: int, text: str, **kw):
    return tg("sendMessage", chat_id=chat, text=text[:4000], **kw)


@router.post("/api/telegram")
async def webhook(request: Request, tasks: BackgroundTasks,
                  x_telegram_bot_api_secret_token: str = Header(default="")):
    if not config.TELEGRAM_BOT_TOKEN:
        raise HTTPException(404, "Telegram bot not configured")
    # Only Telegram knows the secret we gave it in setWebhook.
    if not config.TELEGRAM_WEBHOOK_SECRET or x_telegram_bot_api_secret_token != config.TELEGRAM_WEBHOOK_SECRET:
        raise HTTPException(403, "Bad secret")
    tasks.add_task(handle, await request.json())
    return {"ok": True}


def handle(update: dict):
    if cq := update.get("callback_query"):
        tg("answerCallbackQuery", callback_query_id=cq["id"])
        chat = cq["message"]["chat"]["id"]
        try:
            _, qi, oi = cq.get("data", "").split(":")
            st = _chats.get(chat) or {}
            q = st["questions"][int(qi)]
            answer(chat, int(qi), q.get("options", [])[int(oi)])
        except (ValueError, KeyError, IndexError, TypeError):
            pass  # stale or malformed button
        return

    msg = update.get("message") or {}
    chat, text = (msg.get("chat") or {}).get("id"), (msg.get("text") or "").strip()
    if not chat or not text:
        return
    if text.startswith(("/start", "/help")):
        say(chat, HELP)
        return
    st = _chats.get(chat) or {}
    if st.get("questions"):
        answer(chat, st["index"], text)  # a typed answer to the open question
    elif st.get("busy"):
        say(chat, "Still working on your last request. I'll reply when it's done.")
    else:
        start(chat, text)


def start(chat: int, text: str):
    from api.main import check_limit  # late import: main includes this router
    if len(text) < 2 or len(text) > 200:
        say(chat, HELP)
        return
    try:
        check_limit(f"tg:{chat}")
    except HTTPException as e:
        say(chat, e.detail)
        return
    thread = f"tg-{chat}-{uuid.uuid4().hex[:8]}"
    with _lock:
        _chats[chat] = {"thread": thread, "busy": True}
    run(chat, {"raw_request": text, "user_id": f"tg-{chat}", "auto_approve": True}, thread)


def run(chat: int, inp, thread: str):
    from api.main import _detail, graph
    cfg = {"configurable": {"thread_id": thread}}
    tg("sendChatAction", chat_id=chat, action="typing")
    progress = say(chat, "⏳ On it. I'm reading live job postings; a brief takes about 30 seconds. "
                         "Each step will appear here as it finishes.")
    mid, lines, last, t0 = (progress or {}).get("message_id"), [], 0.0, time.time()
    stop = threading.Event()

    def show(force=False):
        nonlocal last
        if mid and (force or time.time() - last > 1.5):  # stay under edit rate limits
            tail = [] if stop.is_set() else [f"⏳ Working… {int(time.time() - t0)}s"]
            tg("editMessageText", chat_id=chat, message_id=mid, text="\n".join(lines[-15:] + tail))
            last = time.time()

    def heartbeat():  # slow steps (fetch, skills, writing) still show signs of life
        while not stop.wait(4):
            tg("sendChatAction", chat_id=chat, action="typing")
            show()

    threading.Thread(target=heartbeat, daemon=True).start()
    try:
        for chunk in graph().stream(inp, cfg, stream_mode="updates"):
            for node, upd in chunk.items():
                if node == "__interrupt__":
                    continue
                detail = _detail(node, upd)
                lines.append(f"✓ {STEP.get(node, node)}" + (f": {detail}" if detail else ""))
                show()
        stop.set()
        show(force=True)
        snap = graph().get_state(cfg)
        if snap.interrupts:
            pause(chat, thread, snap.interrupts[0].value)
            return
        send_brief(chat, snap.values)
    except Exception as e:  # never leave the chat hanging
        say(chat, f"Something went wrong: {type(e).__name__}: {e}")
    finally:
        stop.set()
    with _lock:
        _chats.pop(chat, None)


def pause(chat: int, thread: str, payload: dict):
    if payload.get("type") != "clarify":  # plan review is skipped in chat; approve as drafted
        run(chat, Command(resume=True), thread)
        return
    with _lock:
        _chats[chat] = {"thread": thread, "busy": False, "questions": payload.get("questions", []),
                        "answers": {}, "index": 0}
    if payload.get("reason"):
        say(chat, f"Quick question first. {payload['reason']}")
    ask(chat)


def ask(chat: int):
    st = _chats[chat]
    i = st["index"]
    q = st["questions"][i]
    buttons = [[{"text": o[:60], "callback_data": f"a:{i}:{j}"}] for j, o in enumerate(q.get("options", []))]
    say(chat, f"{q['question']}\n(tap an option or type your own answer)",
        reply_markup={"inline_keyboard": buttons} if buttons else {"force_reply": True})


def answer(chat: int, i: int, text: str):
    with _lock:
        st = _chats.get(chat)
        if not st or not st.get("questions") or i != st["index"]:
            return  # an old question's button
        q = st["questions"][i]
        st["answers"][q["question"]] = text
        st["index"] += 1
        done = st["index"] >= len(st["questions"])
        if done:
            answers, thread = st["answers"], st["thread"]
            _chats[chat] = {"thread": thread, "busy": True}
    say(chat, f"→ {text}")
    if done:
        run(chat, Command(resume=answers), thread)
    else:
        ask(chat)


def _money(v, cur):
    return f"{v:,.0f} {cur}" if v else "n/a"


def summary(b: dict) -> str:
    o, rec = b["hiring_outlook"], b["recommendations"]
    band = rec["salary_band"]
    pay = (f"{_money(band['median'], band['currency'])}/yr median "
           f"({_money(band['p25'], band['currency'])} – {_money(band['p75'], band['currency'])}, "
           f"{band['disclosed_count']} postings)" if band.get("median") else band.get("note") or "not enough data")
    if band.get("median") and band.get("note"):
        pay += f"\n⚠ {band['note']}"
    rn = b["run_notes"]
    return (f"{b['role']} — {b['location']}\n\n{b['summary']}\n\n"
            f"Outlook: {o['label']} — {o['reason']}\n"
            f"Pay: {pay}\n"
            f"Lead with: {', '.join(rec['top_skills'][:5]) or 'n/a'}\n"
            f"Based on {rn.get('postings_analysed', '?')} postings.")


def send_brief(chat: int, values: dict):
    b = values.get("brief")
    if not b:
        say(chat, "The run ended without a brief. Try a broader role or location.")
        return
    say(chat, summary(b))
    tg("sendDocument", chat_id=chat, files={"document": ("brief.md", values.get("brief_markdown", ""))})
    tg("sendDocument", chat_id=chat,
       files={"document": ("brief.json", json.dumps(b, indent=2, default=str))})
