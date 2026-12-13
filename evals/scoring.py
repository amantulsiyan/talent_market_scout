"""Deterministic scoring for the eval set: clarify precision/recall and brief grounding.

Nothing here calls a model, so CI can test the scorers on their own (tests/test_evals.py).
"""
import json
import re
from itertools import permutations
from pathlib import Path

from scout import config

CASES = Path(__file__).with_name("cases.jsonl")

# Numbers a brief may use without them appearing in the stats: percentile names ("middle 50%"),
# recency windows ("past 7 days") and the confidence thresholds.
CONSTANTS = {25, 50, 75, 7, 14, 30, 90, config.CONF_HIGH, config.CONF_MEDIUM, config.MIN_SALARIES_FOR_STATS}

_NUM = re.compile(r"(?<![\w.])(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)\s*(%|k\b|K\b|lakh|lac|L\b|LPA|cr\b|crore|m\b|M\b)?",
                  re.IGNORECASE)
_SCALE = {"k": 1e3, "lakh": 1e5, "lac": 1e5, "l": 1e5, "lpa": 1e5, "cr": 1e7, "crore": 1e7, "m": 1e6}


def load_cases() -> list[dict]:
    return [json.loads(line) for line in CASES.read_text(encoding="utf-8").splitlines() if line.strip()]


# ---------- clarify behaviour ----------
def score_clarify(results: list[tuple[bool, bool]]) -> dict:
    """results: (expected_should_clarify, agent_asked). 'Positive' = the agent asked."""
    tp = sum(e and a for e, a in results)
    fp = sum(a and not e for e, a in results)
    fn = sum(e and not a for e, a in results)
    n = len(results)
    return {"n": n, "accuracy": round(sum(e == a for e, a in results) / n, 3) if n else 0.0,
            "precision": round(tp / (tp + fp), 3) if tp + fp else 1.0,
            "recall": round(tp / (tp + fn), 3) if tp + fn else 1.0,
            "false_asks": fp, "missed_asks": fn}


# ---------- brief grounding ----------
def numbers_in(text: str) -> list[float]:
    out = []
    for raw, unit in _NUM.findall(text):
        v = float(raw.replace(",", ""))
        if unit and unit.lower() in _SCALE:
            v *= _SCALE[unit.lower()]
        if 1900 <= v <= 2100 and not unit:  # years
            continue
        out.append(v)
    return out


def _leaves(obj) -> list[float]:
    if isinstance(obj, bool):
        return []
    if isinstance(obj, (int, float)):
        return [float(obj)]
    if isinstance(obj, dict):
        return [x for v in obj.values() for x in _leaves(v)]
    if isinstance(obj, list):
        return [x for v in obj for x in _leaves(v)]
    return []


def allowed_numbers(stats: dict, skills: dict, extra: dict | None = None) -> set[float]:
    """Every number the brief could honestly cite: stat leaves, shares as %, and pairwise ratios as %."""
    clean = {k: v for k, v in stats.items() if k not in ("all_ids", "recent_ids", "senior_ids")}
    base = _leaves(clean) + [float(v["count"]) for v in skills.values()] + _leaves(extra or {})
    base = [b for b in base if b]
    allowed = set(base) | {b * 100 for b in base if b <= 1} | {float(c) for c in CONSTANTS}
    counts = [b for b in set(base) if b == int(b) and b < 10_000]
    allowed |= {a / b * 100 for a, b in permutations(counts, 2) if a <= b}
    # The writer may merge near-duplicate employers ("Ryder" + "Ryder System"): allow pairwise sums.
    emp = [float(e["postings"]) for e in stats.get("top_employers", [])]
    allowed |= {a + b for i, a in enumerate(emp) for b in emp[i + 1:]}
    return allowed


def _matches(v: float, allowed: set[float]) -> bool:
    for a in allowed:
        if abs(v - a) <= max(0.051, abs(a) * 0.01):  # 1 dp rounding, or 1% for big money figures
            return True
        if v and abs(a) >= 1000 and abs(v - a) / abs(a) <= 0.05:  # "6.5 lakh" for 6,48,000
            return True
    return False


def check_grounding(brief: dict, stats: dict, skills: dict) -> dict:
    """Return problems found in a brief, checked against the stats it was written from."""
    allowed = allowed_numbers(stats, skills, {"outlook": brief["hiring_outlook"]["signals"],
                                              "band": brief["recommendations"]["salary_band"]})
    valid_ids = set(stats.get("all_ids", []))
    problems: list[str] = []
    texts = [("summary", brief["summary"])] + [(f"insight {i}", x["text"]) for i, x in enumerate(brief["insights"])]
    numbers_checked = 0
    for where, text in texts:
        for v in numbers_in(text):
            numbers_checked += 1
            if not _matches(v, allowed):
                problems.append(f"{where}: number {v:g} not traceable to stats")
    for i, ins in enumerate(brief["insights"]):
        bad = [e for e in ins["evidence_ids"] if e not in valid_ids]
        if bad:
            problems.append(f"insight {i}: {len(bad)} evidence ids not among analysed postings")
        if ins["confidence"] == "High" and ins["posting_count"] < config.CONF_HIGH:
            problems.append(f"insight {i}: High confidence on {ins['posting_count']} postings")
    band = brief["recommendations"]["salary_band"]
    if band["disclosed_count"] < config.MIN_SALARIES_FOR_STATS and band["median"] is not None:
        problems.append(f"salary band given from only {band['disclosed_count']} disclosed salaries")
    if band["median"] is None and not band["note"]:
        problems.append("no salary band and no note saying why")
    if band["note"].startswith("Unreliable"):
        if any(i["confidence"] != "Low" for i in brief["insights"] if i["basis"] == "compensation"):
            problems.append("pay flagged unreliable but a compensation insight is not Low confidence")
    return {"ok": not problems, "numbers_checked": numbers_checked, "problems": problems}
