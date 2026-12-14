"""Deterministic stats, Send fan-out for batched skill extraction, and merge."""
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.types import Send

from scout import config, prompts
from scout.llm import LLMUnavailable, structured
from scout.schemas import BatchSkills, SkillClusters
from scout.skills_alias import grounded, is_role_acronym, is_role_name, looks_like_title, merge, related
from scout.stats import compute_stats


def report_currency(state) -> str:
    return config.ADZUNA_COUNTRIES.get(state["search_plan"]["country_code"], "USD")


def stats_node(state) -> dict:
    postings = state.get("postings", [])
    cur = report_currency(state)
    update = {"stats": compute_stats(postings, cur)}
    wanted = (state["request"].get("currency") or "").upper()
    if wanted and wanted != cur:
        update["assumptions"] = [f"Requested currency {wanted}, but postings are in {cur}; "
                                 f"pay is reported in {cur} (no FX conversion, to keep numbers traceable)"]
    return update


def fan_out(state):
    """Conditional edge: one Send per batch of postings (parallel), or skip if none."""
    postings = state.get("postings", [])
    if not postings:
        return "merge_skills"
    size = config.BATCH_SIZE
    return [Send("analyse_batch", {"batch_id": i // size, "batch": postings[i:i + size]})
            for i in range(0, len(postings), size)]


def analyse_batch(state) -> dict:
    batch = state["batch"]
    text = "\n\n".join(f"[posting_id={p['id']}] {p['title']} @ {p['company']}\n{p['description'][:1500]}"
                       for p in batch)
    notes: list[str] = []
    try:
        out = structured(BatchSkills, [SystemMessage(prompts.SKILLS), HumanMessage(text)], "fast", notes)
    except LLMUnavailable as e:
        return {"batch_results": [{"batch_id": state["batch_id"], "skills": {}, "dropped": 0}],
                "llm_notes": [f"batch {state['batch_id']}: skill extraction failed ({e})"]}
    by_id = {p["id"]: p for p in batch}
    skills, dropped = {}, 0
    for item in out.items:
        p = by_id.get(item.posting_id)
        if p is None:
            continue  # hallucinated id
        text_p = f"{p['title']} {p['description']}"
        keep = [s for s in item.skills if grounded(s, text_p) and not looks_like_title(s, p["title"])
                and not is_role_name(s) and not is_role_acronym(s, text_p)]
        dropped += len(item.skills) - len(keep)
        skills[p["id"]] = keep
    return {"batch_results": [{"batch_id": state["batch_id"], "skills": skills, "dropped": dropped}],
            "llm_notes": notes}


def merge_skills(state) -> dict:
    """Alias map first (deterministic), then an LLM pass that clusters remaining variants."""
    batches = state.get("batch_results", [])
    # Drop "skills" that just restate the requested role ("Registered Nurse" in a nurse search).
    role = state.get("request", {}).get("role", "")
    batches = [{**b, "skills": {pid: [s for s in ss if not looks_like_title(s, role)]
                                for pid, ss in b.get("skills", {}).items()}} for b in batches]
    first = merge(batches)
    names = list(first)[:120]
    if len(names) < 2:
        return {"skills": first}
    notes: list[str] = []
    try:
        clusters = structured(SkillClusters, [SystemMessage(prompts.CLUSTER),
                                              HumanMessage("\n".join(names))], "fast", notes)
    except LLMUnavailable as e:
        return {"skills": first, "llm_notes": [f"skill clustering skipped ({e})"]}
    known = set(names)
    extra = {}
    for g in clusters.groups:
        variants = [v for v in g.variants if v in known]
        if len(variants) < 2:
            continue
        # keep the most frequent variant's spelling unless the model's canonical is one of them
        target = g.canonical if g.canonical in variants else max(variants, key=lambda v: first[v]["count"])
        # Only merge names that look like spellings of each other; the model over-merges.
        extra.update({v: target for v in variants if v == target or related(v, target)})
    merged_into = sorted(f"{v}→{t}" for v, t in extra.items() if v != t)
    out = {"skills": merge(batches, extra)}
    if merged_into:
        out["llm_notes"] = notes + [f"Skill variants merged: {', '.join(merged_into)}"]
    return out
