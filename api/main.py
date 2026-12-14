"""HTTP API around the LangGraph agent.

POST /api/runs                 start a run; streams NDJSON events
POST /api/runs/{thread}/resume answer a pause; streams NDJSON events
GET  /api/runs/{thread}        current state (pending pause or finished brief)
GET  /api/graph                Mermaid source of the graph
GET  /api/health
POST /api/warm                 wake the database and OpenAI connection (called on page load)

Event lines: {"type": "node" | "interrupt" | "done" | "error", ...}
The checkpointer (Postgres when DATABASE_URL is set) holds run state, so a
paused run survives API restarts and can be resumed from any instance.
"""
import json
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from collections import defaultdict, deque
from functools import lru_cache
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langgraph.types import Command
from pydantic import BaseModel, Field

from scout import config
from scout.graph import build_graph
from scout.llm import chat
from scout.nodes.brief import cited_sources

RUNS_PER_HOUR = int(os.getenv("RUNS_PER_HOUR", "5"))

def _origins(raw: str) -> list[str]:
    """Comma-separated origins; tolerant of spaces, trailing slashes and a pasted '# comment'."""
    raw = raw.split("#", 1)[0]
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


_graph_lock = threading.Lock()


@lru_cache(maxsize=1)
def _build():
    return build_graph()


def graph():
    # Building opens the Postgres pool and runs setup(): ~5 s on a cold Neon.
    # The lock stops two first requests from building it twice.
    with _graph_lock:
        return _build()


graph.cache_clear = _build.cache_clear  # tests reset the cached graph between cases


def _warm_openai():
    # One 1-token call per tier opens the TLS connection that langchain-openai's shared
    # HTTP client then reuses; without it the first run's first two calls took 5-12 s.
    if not config.OPENAI_API_KEY:
        return
    for tier in ("fast", "smart"):
        try:
            chat(tier, max_tokens=1).invoke("ok")
        except Exception:  # warm-up only; a real run reports real errors
            pass


@asynccontextmanager
async def lifespan(_app):
    # Warm in the background so the server accepts requests at once,
    # and the first run doesn't pay the setup cost.
    threading.Thread(target=graph, daemon=True).start()
    threading.Thread(target=_warm_openai, daemon=True).start()
    yield


app = FastAPI(title="Talent Market Scout API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins(os.getenv("FRONTEND_ORIGINS", "http://localhost:5173")),
    allow_methods=["*"], allow_headers=["*"],
)


class StartRun(BaseModel):
    request: str = Field(min_length=2, max_length=200)
    user_id: str = Field(default="guest", max_length=60)
    auto_approve: bool = False


class Resume(BaseModel):
    value: Any  # clarify: {question: answer}; plan: true or {field: value}


_hits: dict[str, deque] = defaultdict(deque)


def _rate_limit(req: Request):
    ip = req.headers.get("x-forwarded-for", req.client.host if req.client else "?").split(",")[0].strip()
    check_limit(ip)


def check_limit(key: str):
    """RUNS_PER_HOUR per key: the client IP for the web, the chat id for Telegram."""
    q, now = _hits[key], time.time()
    while q and now - q[0] > 3600:
        q.popleft()
    if len(q) >= RUNS_PER_HOUR:
        raise HTTPException(429, f"Run limit reached ({RUNS_PER_HOUR} per hour). Try again later.")
    q.append(now)


def _detail(node: str, upd: dict) -> str:
    if not isinstance(upd, dict):
        return ""
    if node == "fetch_postings":
        errs = upd.get("api_errors") or []
        return f"fetched {len(upd.get('raw_postings', []))} postings" + (f" ({len(errs)} API issues)" if errs else "")
    if node == "dedupe_filter":
        return f"{len(upd.get('postings', []))} relevant after dedupe"
    if node == "broaden":
        return (upd.get("broaden_log") or [""])[0]
    if node == "plan_search":
        return ", ".join(upd.get("search_plan", {}).get("title_variants", []))
    if node == "analyse_batch":
        b = (upd.get("batch_results") or [{}])[0]
        return f"batch {b.get('batch_id', 0) + 1}: skills from {len(b.get('skills', {}))} postings"
    if node == "approve_plan":
        a = (upd.get("assumptions") or [""])[0]
        if "review skipped" in a:
            return "review skipped"
        return "edited: " + a.split(": ", 1)[1] if a.startswith("Search plan edited") else "as drafted"
    if node == "assess_clarity":
        c = upd.get("clarity", {})
        return "clear" if c.get("is_clear") else "needs clarification"
    return ""


def _final(cfg) -> dict:
    snap = graph().get_state(cfg)
    if snap.interrupts:
        return {"type": "interrupt", "payload": snap.interrupts[0].value}
    v = snap.values
    if not v.get("brief"):
        return {"type": "error", "message": "Run ended without a brief"}
    return {"type": "done", "brief": v["brief"], "markdown": v.get("brief_markdown", ""),
            "postings": cited_sources(v["brief"], v.get("postings", []))}


def _stream(inp, thread_id: str):
    cfg = {"configurable": {"thread_id": thread_id}}

    def gen():
        yield json.dumps({"type": "thread", "thread_id": thread_id}) + "\n"
        try:
            for chunk in graph().stream(inp, cfg, stream_mode="updates"):
                for node, upd in chunk.items():
                    if node == "__interrupt__":
                        continue
                    yield json.dumps({"type": "node", "node": node, "detail": _detail(node, upd)}) + "\n"
            yield json.dumps(_final(cfg), default=str) + "\n"
        except Exception as e:  # never leave the client hanging
            yield json.dumps({"type": "error", "message": f"{type(e).__name__}: {e}"}) + "\n"

    return StreamingResponse(gen(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/health")
def health():
    missing = [k for k in ("OPENAI_API_KEY", "ADZUNA_APP_ID", "ADZUNA_APP_KEY") if not getattr(config, k)]
    graph()  # waits for the warm-up, so "API ready" means a run can start at full speed
    return {"ok": not missing, "missing": missing, "persistence": "postgres" if config.DATABASE_URL else "memory"}


_last_warm = 0.0


def _warm_db():
    # Neon suspends after 5 idle minutes; a first query then takes ~5 s and the pool's
    # idle connections are stale. One cheap read wakes it and refreshes a connection.
    try:
        graph().store.get(("warm",), "ping")
    except Exception:
        pass


@app.post("/api/warm")
def warm():
    """The web app calls this on page load, so the database and OpenAI wake while the
    user types. Kept apart from /api/health so an uptime pinger doesn't hold Neon awake."""
    global _last_warm
    if time.time() - _last_warm > 60:
        _last_warm = time.time()
        threading.Thread(target=_warm_db, daemon=True).start()
        threading.Thread(target=_warm_openai, daemon=True).start()
    return {"ok": True}


@app.get("/api/graph")
def graph_mermaid():
    return {"mermaid": graph().get_graph().draw_mermaid()}


@app.post("/api/runs")
def start_run(body: StartRun, request: Request):
    _rate_limit(request)
    inp = {"raw_request": body.request.strip(), "user_id": body.user_id.strip().lower() or "guest",
           "auto_approve": body.auto_approve}
    return _stream(inp, str(uuid.uuid4()))


@app.post("/api/runs/{thread_id}/resume")
def resume_run(thread_id: str, body: Resume):
    snap = graph().get_state({"configurable": {"thread_id": thread_id}})
    if not snap.interrupts:
        raise HTTPException(409, "This run is not waiting for input")
    return _stream(Command(resume=body.value), thread_id)


@app.get("/api/runs/{thread_id}")
def get_run(thread_id: str):
    cfg = {"configurable": {"thread_id": thread_id}}
    if not graph().get_state(cfg).values:
        raise HTTPException(404, "Unknown run")
    return _final(cfg)


from api import telegram  # noqa: E402  (registers /api/telegram; imports main lazily)

app.include_router(telegram.router)
