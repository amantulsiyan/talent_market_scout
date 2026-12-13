"""Live eval: scores the real agent on evals/cases.jsonl. Needs the API keys in .env.

    python -m evals.run                # clarify behaviour on all 30 cases (LLM only, no jobs API)
    python -m evals.run --grounding    # also run the full graph on the cases marked grounding (uses Adzuna)

Writes evals/report.json and exits non-zero if a threshold is missed.
"""
import argparse
import json
import sys
import uuid
from pathlib import Path

from evals.scoring import check_grounding, load_cases, score_clarify
from scout.nodes.intake import assess_clarity, intake

MIN_PRECISION = 0.8   # an unnecessary question costs the recruiter a round trip
MIN_RECALL = 0.8      # a missed question produces a brief for the wrong role


def eval_clarify(cases: list[dict]) -> tuple[dict, list[dict]]:
    rows = []
    for c in cases:
        state = {"raw_request": c["request"], "user_id": ""}
        state.update(intake(state))
        check = assess_clarity(state)["clarity"]
        asked = not check["is_clear"]
        rows.append({"id": c["id"], "request": c["request"], "expected": c["should_clarify"], "asked": asked,
                     "questions": [q["question"] for q in check["questions"]], "reasoning": check["reasoning"]})
        print(f"{'ok  ' if asked == c['should_clarify'] else 'MISS'} {c['id']} {c['request']!r} asked={asked}")
    return score_clarify([(r["expected"], r["asked"]) for r in rows]), rows


def eval_grounding(cases: list[dict]) -> tuple[dict, list[dict]]:
    from scout.graph import build_graph
    g = build_graph()
    rows = []
    for c in cases:
        cfg = {"configurable": {"thread_id": str(uuid.uuid4())}}
        out = g.invoke({"raw_request": c["request"], "user_id": "", "auto_approve": True}, cfg)
        if "__interrupt__" in out:
            rows.append({"id": c["id"], "ok": False, "problems": ["agent paused to clarify a clear request"]})
            continue
        res = check_grounding(out["brief"], out["stats"], out.get("skills", {}))
        rows.append({"id": c["id"], "request": c["request"], **res})
        print(f"{'ok  ' if res['ok'] else 'FAIL'} {c['id']} {c['request']!r} {res['problems']}")
    passed = sum(r["ok"] for r in rows)
    return {"n": len(rows), "grounded": passed, "rate": round(passed / len(rows), 3) if rows else 0.0}, rows


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--grounding", action="store_true")
    args = ap.parse_args()
    cases = load_cases()
    report = {}
    report["clarify"], report["clarify_rows"] = eval_clarify(cases)
    failed = report["clarify"]["precision"] < MIN_PRECISION or report["clarify"]["recall"] < MIN_RECALL
    if args.grounding:
        report["grounding"], report["grounding_rows"] = eval_grounding([c for c in cases if c.get("grounding")])
        failed |= report["grounding"]["rate"] < 1.0
    Path(__file__).with_name("report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if not k.endswith("_rows")}, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
