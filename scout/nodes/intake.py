"""Intake, clarity check and the clarification pause."""
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.store.base import BaseStore
from langgraph.types import interrupt

from scout import config, prompts
from scout.llm import LLMUnavailable, structured
from scout.schemas import ClarityCheck, HiringRequest


def _prefs(store: BaseStore | None, user_id: str) -> dict:
    if store is None or not user_id or user_id == "guest":  # shared anonymous id: no memory
        return {}
    item = store.get(("prefs", user_id), "defaults")
    return item.value if item else {}


def intake(state, *, store: BaseStore = None) -> dict:
    notes: list[str] = []
    text = state["raw_request"]
    try:
        req = structured(HiringRequest, [SystemMessage(prompts.INTAKE), HumanMessage(text)], "fast", notes)
    except LLMUnavailable as e:
        role, _, loc = text.partition(",")
        req = HiringRequest(role=role.strip() or text, location=loc.strip())
        notes.append(f"intake: LLM unavailable, split on comma ({e})")

    assumptions = []
    prefs = _prefs(store, state.get("user_id", ""))
    if not req.currency and prefs.get("currency"):
        req.currency = prefs["currency"]
        assumptions.append(f"Currency {req.currency} taken from your saved preferences")
    return {"request": req.model_dump(), "clarify_rounds": 0, "fetch_attempts": 0,
            "assumptions": assumptions, "llm_notes": notes}


def assess_clarity(state) -> dict:
    req = state["request"]
    qa = state.get("clarification_qa", [])
    rounds = state.get("clarify_rounds", 0)
    notes: list[str] = []
    ctx = f"Request: {state['raw_request']}\nParsed: {req}\n"
    if qa:
        ctx += "Previous clarifications:\n" + "\n".join(f"Q: {x['question']}\nA: {x['answer']}" for x in qa)
    if rounds >= config.MAX_CLARIFY_ROUNDS:
        ctx += "\nThe user has been asked enough. You MUST set is_clear=true and record assumptions."
    try:
        check = structured(ClarityCheck, [SystemMessage(prompts.CLARITY), HumanMessage(ctx)], "smart", notes)
    except LLMUnavailable as e:
        check = ClarityCheck(is_clear=True, reasoning="LLM unavailable", refined_role=req["role"],
                             refined_location=req["location"],
                             assumptions=[f"Could not verify clarity (LLM unavailable); used request as given"])
        notes.append(str(e))

    if rounds >= config.MAX_CLARIFY_ROUNDS or not check.questions:
        check.is_clear = True
    check.questions = check.questions[:3]

    update = {"clarity": check.model_dump(), "llm_notes": notes}
    if check.is_clear:
        update["request"] = {**req, "role": check.refined_role, "location": check.refined_location}
        update["assumptions"] = check.assumptions
    return update


def clarify(state) -> dict:
    """Human-in-the-loop pause. Nothing with side effects runs before interrupt():
    on resume LangGraph re-executes this node from the top with the resume value."""
    questions = state["clarity"]["questions"]
    answers = interrupt({"type": "clarify", "reason": state["clarity"]["reasoning"],
                         "questions": questions})
    # Accept {question: answer}, [answer, ...] or a single string
    if isinstance(answers, dict):
        pairs = [(q["question"], str(answers.get(q["question"], "")).strip()) for q in questions]
    elif isinstance(answers, list):
        pairs = [(q["question"], str(a).strip()) for q, a in zip(questions, answers)]
    else:
        pairs = [(questions[0]["question"] if questions else "Clarify", str(answers).strip())]
    qa = [{"question": q, "answer": a or "(no answer)"} for q, a in pairs]
    return {"clarification_qa": qa, "clarify_rounds": state.get("clarify_rounds", 0) + 1}


def route_clarity(state) -> str:
    return "plan_search" if state["clarity"]["is_clear"] else "clarify"
