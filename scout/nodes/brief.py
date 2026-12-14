"""Write the structured brief (LLM words, code numbers) and render Markdown."""
import json

from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.store.base import BaseStore

from scout import config, prompts
from scout.llm import LLMUnavailable, structured
from scout.outlook import confidence, hiring_outlook
from scout.schemas import (BriefDraft, HiringOutlook, Insight, InsightDraft, MarketBrief, PayCheck,
                           Recommendations, RunNotes, SalaryBand)


def _evidence(basis: str, stats: dict, skills: dict) -> tuple[int, list[str], bool]:
    """(posting_count, evidence_ids, mixed) behind an insight of this basis."""
    sal = stats["salary"]
    if basis == "compensation":
        return sal["n"], sal["evidence_ids"], (sal.get("dispersion") or 0) > 0.6
    if basis == "recency":
        return len(stats["recent_ids"]), stats["recent_ids"], False
    if basis == "employers":
        # Employer findings are judged over the whole sample (unique employers, concentration);
        # evidence lists the top employers' postings first.
        ids = [i for e in stats["top_employers"] for i in e["evidence_ids"]]
        rest = [i for i in stats["all_ids"] if i not in set(ids)]
        return stats["postings"], ids + rest, False
    if basis == "skills" and skills:
        top = next(iter(skills.values()))
        return top["count"], top["evidence_ids"], False
    return stats["postings"], stats["all_ids"], False


def _fallback_draft(req: dict, stats: dict, skills: dict, label: str) -> BriefDraft:
    sal = stats["salary"]
    ins = [InsightDraft(text=f"{stats['postings']} relevant postings from {stats['unique_employers']} employers.",
                        basis="demand")]
    if sal["median"]:
        ins.append(InsightDraft(text=f"Median disclosed pay {sal['median']:,} {sal['currency']}/yr "
                                     f"(middle 50%: {sal['p25']:,}-{sal['p75']:,}).", basis="compensation"))
    if skills:
        ins.append(InsightDraft(text="Most requested skills: " + ", ".join(list(skills)[:5]) + ".",
                                basis="skills"))
    return BriefDraft(summary=f"Automated summary for {req['role']} in {req['location']} "
                              "(language model unavailable; numbers computed directly from postings).",
                      insights=ins, suggested_title=req["role"],
                      outlook_reason=f"Outlook '{label}' from the demand-pressure score.")


def write_brief(state) -> dict:
    req, stats, skills = state["request"], state["stats"], state.get("skills", {})
    sal = stats["salary"]
    label, score, signals = hiring_outlook(stats)
    notes: list[str] = []
    n = stats["postings"]

    plan = state.get("search_plan", {})
    unsupported = plan.get("country_code") not in config.ADZUNA_COUNTRIES
    broadened_away = bool(state.get("broaden_log")) and not plan.get("location") and req.get("location")
    display_location = f"{req['location']} (searched nationwide)" if broadened_away and n else req["location"]

    # Pay audit: the model judges plausibility of the code-computed band; it never edits the numbers.
    pay_warning = ""
    if sal["median"]:
        try:
            check = structured(PayCheck, [SystemMessage(prompts.PAY_CHECK), HumanMessage(json.dumps({
                "role": req["role"], "location": display_location, "currency": sal["currency"],
                "annual_p25": sal["p25"], "annual_median": sal["median"], "annual_p75": sal["p75"]}))],
                "smart", notes)
            if not check.plausible:
                pay_warning = check.reason
                notes.append(f"Pay audit flagged the band as implausible: {check.reason}")
        except LLMUnavailable as e:
            notes.append(f"pay audit skipped ({e})")

    if n == 0 and unsupported:
        draft = BriefDraft(
            summary=f"The jobs source (Adzuna) does not cover {req['location']}, so no market figures can "
                    "be given. Supported countries include the US, UK, India, Canada, Australia, Singapore "
                    "and most of Western Europe.",
            insights=[], suggested_title=req["role"],
            outlook_reason="Not assessed: no data source for this country (label is a placeholder).")
    elif n == 0:
        draft = BriefDraft(
            summary=f"No relevant postings were found for {req['role']} in {req['location']} even after "
                    "broadening the search, so no market figures can be given.",
            insights=[], suggested_title=req["role"],
            outlook_reason="No matching postings even after broadening: the role is too niche to "
                           "measure here, so expect slow sourcing (directional only).")
    else:
        payload = {
            "role": req["role"], "location": req["location"], "stats": {
                k: v for k, v in stats.items() if k not in ("all_ids", "recent_ids", "senior_ids")},
            "top_skills": {s: v["count"] for s, v in list(skills.items())[:15]},
            "broadening": state.get("broaden_log", []),
            "outlook_label": label, "outlook_signals": signals,
            "requested_location": req["location"], "searched_location": plan.get("location") or "whole country",
        }
        if pay_warning:
            payload["pay_warning"] = pay_warning
        payload["stats"]["salary"] = {k: v for k, v in sal.items() if k != "evidence_ids"}
        payload["stats"]["top_employers"] = [{"company": e["company"], "postings": e["postings"]}
                                             for e in stats["top_employers"]]
        try:
            draft = structured(BriefDraft, [SystemMessage(prompts.BRIEF),
                                            HumanMessage(json.dumps(payload, default=str))], "smart", notes)
        except LLMUnavailable as e:
            notes.append(f"write_brief: {e}; used template brief")
            draft = _fallback_draft(req, stats, skills, label)

    insights = []
    for d in draft.insights:
        count, ids, mixed = _evidence(d.basis, stats, skills)
        conf = "Low" if (d.basis == "compensation" and pay_warning) else confidence(count, mixed)
        insights.append(Insight(text=d.text, basis=d.basis, confidence=conf,
                                posting_count=count, evidence_ids=ids))

    if pay_warning:
        band_note = f"Unreliable: source pay data looks inconsistent ({pay_warning})"
    elif not sal["median"]:
        band_note = f"Only {sal['n']} postings disclosed pay (need 5); no reliable band."
    else:
        band_note = ""
    api_errors = list(dict.fromkeys(state.get("api_errors", [])))  # dedupe, keep order
    batch = state.get("batch_results", [])
    brief = MarketBrief(
        role=req["role"], location=display_location, summary=draft.summary, insights=insights,
        recommendations=Recommendations(
            job_title=draft.suggested_title,
            salary_band=SalaryBand(currency=sal["currency"], p25=sal["p25"], median=sal["median"],
                                   p75=sal["p75"], disclosed_count=sal["n"], note=band_note),
            top_skills=list(skills)[:5]),
        hiring_outlook=HiringOutlook(label=label, reason=draft.outlook_reason, score=score, signals=signals),
        run_notes=RunNotes(
            questions_and_answers=state.get("clarification_qa", []),
            assumptions=state.get("assumptions", []),
            search_plan=state.get("search_plan", {}),
            broaden_steps=state.get("broaden_log", []),
            postings_fetched=len(state.get("raw_postings", [])),
            postings_analysed=n,
            salary_audit=sal["audit"],
            skills_dropped_ungrounded=sum(b.get("dropped", 0) for b in batch),
            api_errors=api_errors,
            llm_notes=state.get("llm_notes", []) + notes,
        ),
    )
    return {"brief": brief.model_dump()}


SOURCES_PER_INSIGHT = 3


def cited_sources(brief: dict, postings: list[dict]) -> dict[str, dict]:
    """Posting id -> {title, company, location, url} for every posting an insight cites."""
    ids = {i for ins in brief["insights"] for i in ins["evidence_ids"]}
    return {p["id"]: {"title": p["title"], "company": p["company"], "location": p["location"], "url": p["url"]}
            for p in postings if p["id"] in ids}


def _md_text(s: str) -> str:
    """Escape characters that would break a Markdown link label."""
    return s.replace("\\", "\\\\").replace("[", "\\[").replace("]", "\\]")


def to_markdown(b: dict, postings: dict[str, dict] | None = None) -> str:
    """Render the brief. With `postings` (id -> posting), each insight lists links to the postings behind it."""
    postings = postings or {}
    r, o, rn = b["recommendations"], b["hiring_outlook"], b["run_notes"]
    band = r["salary_band"]
    pay = (f"{band['p25']:,.0f} – {band['p75']:,.0f} {band['currency']}/yr (median {band['median']:,.0f}; "
           f"{band['disclosed_count']} postings)" if band["median"] else band["note"] or "n/a")
    if band["median"] and band["note"]:
        pay += f" — **{band['note']}**"
    lines = [f"# Talent Market Brief: {b['role']} — {b['location']}", "", b["summary"], "",
             f"**Hiring outlook: {o['label']}** — {o['reason']}", "", "## Insights", ""]
    for i in b["insights"]:
        lines.append(f"- **[{i['confidence']}]** {i['text']} _(n={i['posting_count']}, {i['basis']})_")
        refs = [postings[x] for x in i["evidence_ids"] if x in postings and postings[x].get("url")]
        for p in refs[:SOURCES_PER_INSIGHT]:
            lines.append(f"  - [{_md_text(p['title'])}, {_md_text(p['company'])}]({p['url']})")
        if len(refs) > SOURCES_PER_INSIGHT:
            extra = len(refs) - SOURCES_PER_INSIGHT
            lines.append(f"  - and {extra} more posting{'s' if extra > 1 else ''}")
    lines += ["", "## Recommendations", "", f"- **Job title:** {r['job_title']}", f"- **Salary band:** {pay}",
              f"- **Lead skills:** {', '.join(r['top_skills']) or 'n/a'}", "", "## Run notes", ""]
    if rn["questions_and_answers"]:
        lines.append("**Clarifying questions**")
        lines += [f"- Q: {x['question']} — A: {x['answer']}" for x in rn["questions_and_answers"]]
    lines += [f"- Postings fetched: {rn['postings_fetched']}, analysed (deduped, relevant): {rn['postings_analysed']}",
              f"- Search plan: {rn['search_plan'].get('title_variants')} in "
              f"'{rn['search_plan'].get('location') or 'whole country'}' "
              f"({rn['search_plan'].get('country_code')}), last {rn['search_plan'].get('max_days_old')} days",
              f"- Salary audit: {rn['salary_audit']}",
              f"- Ungrounded skills dropped: {rn['skills_dropped_ungrounded']}"]
    lines += [f"- Broadened: {s}" for s in rn["broaden_steps"]]
    lines += [f"- Assumption: {a}" for a in rn["assumptions"]]
    lines += [f"- API issue: {e}" for e in rn["api_errors"]]
    return "\n".join(lines) + "\n"


def render(state, *, store: BaseStore = None) -> dict:
    cur = state["request"].get("currency")
    if store is not None and state.get("user_id") not in (None, "", "guest") and cur:
        store.put(("prefs", state["user_id"]), "defaults", {"currency": cur.upper()})
    postings = {p["id"]: p for p in state.get("postings", [])}
    return {"brief_markdown": to_markdown(state["brief"], postings)}
