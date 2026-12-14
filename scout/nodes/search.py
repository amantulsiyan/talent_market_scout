"""Plan, approve, fetch (tool calling), dedupe, enough-postings routing, broaden."""
import copy

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langgraph.types import interrupt

from scout import config, prompts
from scout.llm import LLMUnavailable, chat, structured
from scout.schemas import SearchPlan
from scout.stats import dedupe, is_relevant
from scout.tools.adzuna import search_jobs


def plan_search(state) -> dict:
    req = state["request"]
    notes: list[str] = []
    ctx = (f"Role: {req['role']}\nLocation: {req['location']}\nCountry code: {req.get('country_code')}\n"
           f"Seniority: {req.get('seniority')}\nWork mode: {req.get('work_mode')}\n"
           f"Clarifications: {state.get('clarification_qa', [])}")
    try:
        plan = structured(SearchPlan, [SystemMessage(prompts.PLAN), HumanMessage(ctx)], "smart", notes)
    except LLMUnavailable as e:
        plan = SearchPlan(title_variants=[req["role"]], location=req["location"],
                          country_code=req.get("country_code") or "", rationale="fallback plan")
        notes.append(str(e))
    plan.country_code = (plan.country_code or req.get("country_code")
                         or config.guess_country(req["location"]) or "").lower()
    plan.title_variants = plan.title_variants[:4] or [req["role"]]
    plan.target_postings = min(plan.target_postings, config.MAX_POSTINGS)
    return {"search_plan": plan.model_dump(), "llm_notes": notes}


def describe_edit(old: dict, new: dict) -> str:
    """Plain summary of what the user changed in the plan."""
    parts = []
    if old.get("title_variants") != new.get("title_variants"):
        parts.append("titles " + ", ".join(new.get("title_variants", [])))
    if old.get("location") != new.get("location"):
        parts.append(f"location {new.get('location') or 'whole country'}")
    if old.get("max_days_old") != new.get("max_days_old"):
        parts.append(f"last {new.get('max_days_old')} days instead of {old.get('max_days_old')}")
    return "; ".join(parts) or "no changes"


def approve_plan(state) -> dict:
    """Second HITL pause: user approves or edits the plan before any API spend."""
    if state.get("auto_approve"):
        return {"assumptions": ["Search plan used without review (review skipped)"]}
    decision = interrupt({"type": "approve_plan", "plan": state["search_plan"]})
    if isinstance(decision, dict) and decision:
        try:
            edited = SearchPlan(**{**state["search_plan"], **decision})
            return {"search_plan": edited.model_dump(),
                    "assumptions": ["Search plan edited before fetching: "
                                    + describe_edit(state["search_plan"], edited.model_dump())]}
        except Exception as e:  # invalid edit: keep the original plan, say so
            return {"assumptions": [f"Ignored invalid plan edit ({e}); used the drafted plan"]}
    return {}


def fetch_postings(state) -> dict:
    """The model decides which searches/pages to run via the bound search_jobs tool."""
    plan = state["search_plan"]
    attempt = state.get("fetch_attempts", 0) + 1
    have = len(state.get("postings", []))
    msgs =[SystemMessage(prompts.FETCH.format(max_calls=config.MAX_TOOL_CALLS_PER_FETCH)),
            HumanMessage(f"Search plan: {plan}\nRelevant postings already collected: {have}. "
                         f"Target: {plan['target_postings']}.")]
    got, errors, calls = [], [], 0
    try:
        model = chat("fast").bind_tools([search_jobs])
        while calls < config.MAX_TOOL_CALLS_PER_FETCH:
            ai = model.invoke(msgs)
            msgs.append(ai)
            if not ai.tool_calls:
                break
            for tc in ai.tool_calls:
                calls += 1
                args = {**tc["args"], "country_code": tc["args"].get("country_code") or plan["country_code"],
                        "max_days_old": tc["args"].get("max_days_old") or plan["max_days_old"]}
                res = search_jobs.invoke(args)
                if res.get("error"):
                    errors.append(res["error"])
                got.extend(res.get("postings", []))
                msgs.append(ToolMessage(
                    content=f"{len(res.get('postings', []))} postings"
                            + (f" (of {res.get('total')} total)" if res.get("total") else "")
                            + (f"; ERROR: {res['error']}" if res.get("error") else ""),
                    tool_call_id=tc["id"]))
                if len(got) + have >= plan["target_postings"] or calls >= config.MAX_TOOL_CALLS_PER_FETCH:
                    break
            if len(got) + have >= plan["target_postings"]:
                break
    except Exception as e:  # LLM down: deterministic fallback, one page per variant
        errors.append(f"fetch agent LLM failed ({e}); used deterministic search")
        from scout.tools.adzuna import fetch_page
        for v in plan["title_variants"]:
            res = fetch_page(plan["country_code"], v, plan["location"], 1, plan["max_days_old"])
            got.extend(res.get("postings", []))
            if res.get("error"):
                errors.append(res["error"])
    return {"raw_postings": got, "api_errors": errors, "fetch_attempts": attempt}


def dedupe_filter(state) -> dict:
    plan = state["search_plan"]
    unique, _ = dedupe(state.get("raw_postings", []))
    relevant = [p for p in unique if is_relevant(p, plan["title_variants"])]
    return {"postings": relevant[: config.MAX_POSTINGS]}


def route_enough(state) -> str:
    n = len(state.get("postings", []))
    retries_used = state.get("fetch_attempts", 1) - 1
    unsupported = state["search_plan"]["country_code"] not in config.ADZUNA_COUNTRIES
    if n >= config.MIN_POSTINGS or retries_used >= config.MAX_BROADEN_RETRIES or unsupported:
        return "compute_stats"
    return "broaden"


def broaden(state) -> dict:
    """Deterministic, explainable broadening ladder (one rung per retry)."""
    plan = copy.deepcopy(state["search_plan"])
    retry = state.get("fetch_attempts", 1)  # 1 -> first broaden, 2 -> second
    n = len(state.get("postings", []))
    if retry == 1:
        plan["seniority"] = None
        plan["max_days_old"] = max(plan["max_days_old"], 60)
        # Only fall back to the bare head noun for multi-word roles whose head is specific enough;
        # "Python Developer" -> "developer" would pull in unrelated Java/SAP jobs.
        words = state["request"]["role"].lower().split()
        generic = {"developer", "engineer", "manager", "analyst", "consultant", "specialist",
                   "associate", "executive", "officer", "assistant", "technician", "operator"}
        head = words[-1] if words else ""
        step = f"Only {n} postings: dropped seniority, widened dates to {plan['max_days_old']} days"
        if head and head not in generic and head not in [v.lower() for v in plan["title_variants"]]:
            plan["title_variants"] = plan["title_variants"] + [head]
            step += f", added generic title '{head}'"
    else:
        old = plan["location"] or "whole country"
        plan["location"] = ""
        plan["max_days_old"] = 90
        step = f"Only {n} postings: widened location from '{old}' to the whole country, dates to 90 days"
    return {"search_plan": plan, "broaden_log": [step]}
