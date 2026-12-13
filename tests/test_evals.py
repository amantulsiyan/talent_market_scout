"""The eval set is well-formed, and the grounding checker passes honest briefs and catches planted errors."""
import copy

from evals.scoring import check_grounding, load_cases, numbers_in, score_clarify
from tests.test_graph import patched, run  # noqa: F401 - pytest fixture


def test_cases_are_labelled_and_balanced():
    cases = load_cases()
    assert len(cases) == 30 and len({c["id"] for c in cases}) == 30
    asks = sum(c["should_clarify"] for c in cases)
    assert 10 <= asks <= 20
    assert all(c["why"] for c in cases)
    assert all(not c["should_clarify"] for c in cases if c.get("grounding"))


def test_clarify_scoring():
    s = score_clarify([(True, True), (True, False), (False, True), (False, False)])
    assert s == {"n": 4, "accuracy": 0.5, "precision": 0.5, "recall": 0.5, "false_asks": 1, "missed_asks": 1}


def test_number_parsing():
    assert numbers_in("38 postings (35.5%) since 2025, ₹6.5 lakh, $95k, 1,20,000") == [38, 35.5, 650000, 95000, 120000]


def _honest_run():
    _, _, out = run("Data Analyst, Austin")
    brief = out["brief"]
    n = out["stats"]["postings"]
    brief["summary"] = f"{n} postings from {out['stats']['unique_employers']} employers."
    brief["insights"][0]["text"] = f"{out['stats']['salary']['n']} of {n} postings disclosed pay."
    return brief, out["stats"], out["skills"]


def test_grounding_passes_honest_brief(patched):  # noqa: F811
    patched(60)
    brief, stats, skills = _honest_run()
    res = check_grounding(brief, stats, skills)
    assert res["ok"], res["problems"]
    assert res["numbers_checked"] >= 4


def test_grounding_catches_planted_errors(patched):  # noqa: F811
    patched(60)
    brief, stats, skills = _honest_run()
    bad = copy.deepcopy(brief)
    bad["summary"] = "There are 4321 postings."
    bad["insights"][0]["evidence_ids"] = ["not-a-posting"]
    bad["insights"][1]["posting_count"], bad["insights"][1]["confidence"] = 3, "High"
    problems = check_grounding(bad, stats, skills)["problems"]
    assert any("4321" in p for p in problems)
    assert any("evidence ids" in p for p in problems)
    assert any("High confidence" in p for p in problems)
