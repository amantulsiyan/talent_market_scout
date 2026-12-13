"""Explainable hiring-outlook score and code-set confidence tags.

Adzuna gives demand-side data only (no candidate supply), so the outlook is a
demand-pressure proxy; this limitation is stated in the README and write-up.
"""
from scout import config


def hiring_outlook(stats: dict) -> tuple[str, int, dict]:
    n = stats["postings"]
    signals = {
        "postings": n,
        "unique_employers": stats["unique_employers"],
        "recent_7d_share": stats["recent_7d_share"],
        "senior_share": stats["senior_share"],
    }
    if n == 0:
        # Nothing measurable: a role this niche means sourcing will be slow. Score 0 marks it.
        return "Hard to fill", 0, {**signals, "note": "no postings found"}
    score = 0
    score += 2 if n >= 100 else 1 if n >= config.MIN_POSTINGS else 0      # volume of demand
    score += 1 if stats["unique_employers"] >= 30 else 0                   # many employers competing
    score += 1 if stats["recent_7d_share"] >= 0.4 else 0                   # fresh / urgent demand
    score += 1 if stats["senior_share"] >= 0.4 else 0                      # experienced profiles are scarcer
    label = "Hard to fill" if score >= 4 else "Competitive" if score >= 2 else "Favourable"
    return label, score, signals


def confidence(count: int, mixed: bool = False) -> str:
    level = "High" if count >= config.CONF_HIGH else "Medium" if count >= config.CONF_MEDIUM else "Low"
    if mixed and level == "High":
        level = "Medium"
    elif mixed and level == "Medium":
        level = "Low"
    return level
