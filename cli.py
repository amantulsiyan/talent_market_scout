"""Run the agent from the terminal and save the brief.

    python cli.py "Engineer, Texas"
    python cli.py "Data Analyst, Bangalore" --auto-approve --out samples/clear_data_analyst_bangalore
"""
import argparse
import json
import pathlib
import uuid

from langgraph.types import Command

from scout.graph import build_graph
from scout.nodes.brief import cited_sources


def ask_clarify(payload: dict) -> dict:
    print(f"\nThe agent needs clarification: {payload.get('reason', '')}")
    answers = {}
    for q in payload["questions"]:
        opts = q.get("options") or []
        print(f"\n? {q['question']}")
        for i, o in enumerate(opts, 1):
            print(f"   {i}. {o}")
        a = input("> ").replace("﻿", "").strip()
        answers[q["question"]] = opts[int(a) - 1] if a.isdigit() and 0 < int(a) <= len(opts) else a
    return answers


def ask_plan(payload: dict):
    print("\nProposed search plan:\n" + json.dumps(payload["plan"], indent=2))
    a = input("Approve? [Enter = yes, or JSON with fields to change]: ").strip()
    if not a:
        return True
    try:
        return json.loads(a)
    except json.JSONDecodeError:
        print("Not valid JSON; approving as drafted.")
        return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("request")
    ap.add_argument("--user", default="cli-user")
    ap.add_argument("--auto-approve", action="store_true")
    ap.add_argument("--out", default=None, help="folder for brief.json / brief.md / questions.md")
    args = ap.parse_args()

    graph = build_graph()
    cfg = {"configurable": {"thread_id": str(uuid.uuid4())}}
    result = graph.invoke({"raw_request": args.request, "user_id": args.user,
                           "auto_approve": args.auto_approve}, cfg)
    asked = []
    while result.get("__interrupt__"):
        payload = result["__interrupt__"][0].value
        if payload["type"] == "clarify":
            ans = ask_clarify(payload)
            asked.append(ans)
        else:
            ans = ask_plan(payload)
        result = graph.invoke(Command(resume=ans), cfg)

    md = result["brief_markdown"]
    print("\n" + md)
    out = pathlib.Path(args.out or f"runs/{cfg['configurable']['thread_id']}")
    out.mkdir(parents=True, exist_ok=True)
    # Same `sources` map the web app adds to its JSON download: cited posting id -> title, company, url.
    sources = cited_sources(result["brief"], result.get("postings", []))
    (out / "brief.json").write_text(json.dumps({**result["brief"], "sources": sources}, indent=2), encoding="utf-8")
    (out / "brief.md").write_text(md, encoding="utf-8")
    qa = result["brief"]["run_notes"]["questions_and_answers"]
    (out / "questions.md").write_text(
        "# Clarifying questions\n\n" + ("\n".join(f"- **Q:** {x['question']}\n  **A:** {x['answer']}" for x in qa)
                                        if qa else "None: the request was clear.") + "\n", encoding="utf-8")
    print(f"Saved to {out}/")


if __name__ == "__main__":
    main()
