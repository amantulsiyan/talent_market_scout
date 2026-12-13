"""Graph-level tests: real LangGraph routing/interrupts, fake LLM and fake Adzuna."""
import uuid

import pytest
from langgraph.types import Command

import scout.nodes.analyse as analyse_mod
import scout.nodes.brief as brief_mod
import scout.nodes.intake as intake_mod
import scout.nodes.search as search_mod
import scout.tools.adzuna as adzuna
from scout.graph import build_graph
from scout.schemas import (BatchSkills, BriefDraft, ClarifyQuestion, ClarityCheck, HiringRequest,
                           InsightDraft, MarketBrief, PayCheck, PostingSkills, SearchPlan, SkillClusters)


def fake_structured(schema, messages, tier="fast", notes=None):
    text = messages[-1].content
    if schema is HiringRequest:
        role, _, loc = text.partition(",")
        return HiringRequest(role=role.strip(), location=loc.strip(), country_code="us")
    if schema is ClarityCheck:
        if "Engineer" in text and "Previous clarifications" not in text:
            return ClarityCheck(is_clear=False, reasoning="Engineer is broad",
                                questions=[ClarifyQuestion(question="Which engineer?",
                                                           options=["Software", "Civil"])],
                                refined_role="Engineer", refined_location="Texas")
        role = "Software Engineer" if "Engineer" in text else text.split("Request: ")[1].split(",")[0]
        return ClarityCheck(is_clear=True, reasoning="ok", refined_role=role, refined_location="Austin")
    if schema is SearchPlan:
        return SearchPlan(title_variants=["engineer"], location="Austin", country_code="us")
    if schema is BatchSkills:
        ids = [line.split("posting_id=")[1].split("]")[0] for line in text.split("\n") if "posting_id=" in line]
        return BatchSkills(items=[PostingSkills(posting_id=i, skills=["SQL", "Postgres"]) for i in ids])
    if schema is SkillClusters:
        return SkillClusters(groups=[])
    if schema is PayCheck:
        return PayCheck(plausible="99999" not in text, reason="test")
    if schema is BriefDraft:
        return BriefDraft(summary="s", insights=[InsightDraft(text="t", basis="demand"),
                                                 InsightDraft(text="pay", basis="compensation")],
                          suggested_title="Engineer", outlook_reason="r")
    raise AssertionError(schema)


def make_fetch(n_per_call):
    calls = {"n": 0}

    def fetch_page(country, what, where, page, max_days_old):
        calls["n"] += 1
        base = calls["n"] * 1000
        return {"postings": [{
            "id": str(base + i), "title": f"Software Engineer {base + i}", "company": f"Co{i % 40}",
            "location": "Austin", "created": "2026-12-10T00:00:00Z",
            "description": f"Unique role {base + i} needing SQL and Postgres experience for our platform team",
            "salary_min": 90000 + i * 100, "salary_max": 110000 + i * 100, "salary_predicted": False,
            "contract_time": "full_time", "category": None, "url": ""} for i in range(n_per_call)]}
    return fetch_page, calls


@pytest.fixture
def patched(monkeypatch):
    for mod in (intake_mod, search_mod, analyse_mod, brief_mod):
        monkeypatch.setattr(mod, "structured", fake_structured, raising=False)

    def no_llm(*a, **k):
        raise RuntimeError("no LLM in tests")
    monkeypatch.setattr(search_mod, "chat", no_llm)  # forces deterministic fetch fallback

    def use(n):
        fp, calls = make_fetch(n)
        monkeypatch.setattr(adzuna, "fetch_page", fp)
        return calls
    return use


def run(request, resume=None):
    g = build_graph()
    cfg = {"configurable": {"thread_id": str(uuid.uuid4())}}
    out = g.invoke({"raw_request": request, "user_id": "t", "auto_approve": True}, cfg)
    return g, cfg, out


def test_clear_request_skips_pause(patched):
    patched(60)
    _, _, out = run("Data Analyst, Austin")
    assert "__interrupt__" not in out
    brief = MarketBrief(**out["brief"])
    assert brief.run_notes.questions_and_answers == []
    assert brief.recommendations.top_skills[0] == "PostgreSQL" or "SQL" in brief.recommendations.top_skills


def test_ambiguous_request_pauses_and_resumes(patched):
    patched(60)
    g, cfg, out = run("Engineer, Texas")
    payload = out["__interrupt__"][0].value
    assert payload["type"] == "clarify" and payload["questions"][0]["question"] == "Which engineer?"
    out = g.invoke(Command(resume={"Which engineer?": "Software"}), cfg)
    assert "__interrupt__" not in out
    qa = out["brief"]["run_notes"]["questions_and_answers"]
    assert qa == [{"question": "Which engineer?", "answer": "Software"}]


def test_plan_approval_pause_and_edit(patched):
    patched(60)
    g = build_graph()
    cfg = {"configurable": {"thread_id": str(uuid.uuid4())}}
    out = g.invoke({"raw_request": "Data Analyst, Austin", "user_id": "t", "auto_approve": False}, cfg)
    assert out["__interrupt__"][0].value["type"] == "approve_plan"
    out = g.invoke(Command(resume={"max_days_old": 14}), cfg)
    assert out["search_plan"]["max_days_old"] == 14


def test_too_few_postings_broadens_twice_then_continues(patched):
    calls = patched(3)
    _, _, out = run("Data Analyst, Austin")
    assert out["fetch_attempts"] == 3
    assert len(out["brief"]["run_notes"]["broaden_steps"]) == 2
    n = out["brief"]["run_notes"]["postings_analysed"]
    assert n < 30  # still below the threshold after 2 retries, yet the run finished
    assert all(i["confidence"] != "High" for i in out["brief"]["insights"])


def test_implausible_pay_is_flagged_low(patched, monkeypatch):
    patched(60)
    import scout.nodes.brief as b
    real = b.structured

    def flag_pay(schema, messages, tier="fast", notes=None):
        if schema is PayCheck:
            return PayCheck(plausible=False, reason="order of magnitude too low")
        return real(schema, messages, tier, notes)
    monkeypatch.setattr(b, "structured", flag_pay)
    _, _, out = run("Data Analyst, Austin")
    band = out["brief"]["recommendations"]["salary_band"]
    assert band["note"].startswith("Unreliable") and band["median"] is not None  # numbers kept, flagged
    assert all(i["confidence"] == "Low" for i in out["brief"]["insights"] if i["basis"] == "compensation")


def test_large_volume_is_batched(patched):
    patched(300)
    _, _, out = run("Data Analyst, Austin")
    assert out["brief"]["run_notes"]["postings_analysed"] == 300
    assert len(out["batch_results"]) == 6  # 300 / BATCH_SIZE(50)
    assert out["skills"]["PostgreSQL"]["count"] == 300  # Postgres+PostgreSQL counted once per posting
