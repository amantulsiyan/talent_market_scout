"""Salary normalisation to one currency and an annual period.

Adzuna mostly reports annual figures but postings mix in hourly/monthly
amounts. We infer the period from magnitude (thresholds per currency) and
record every conversion in an audit for the brief's run notes.
"""
import statistics

# (hourly_below, monthly_below) per currency; above monthly_below => annual
PERIOD_THRESHOLDS = {
    "INR": (2_000, 100_000),
    "JPY": (10_000, 1_000_000),
}
DEFAULT_THRESHOLDS = (200, 10_000)
HOURS_PER_YEAR = 2080


def annualise(amount: float, currency: str) -> tuple[float, str]:
    hourly, monthly = PERIOD_THRESHOLDS.get(currency, DEFAULT_THRESHOLDS)
    if amount < hourly:
        return amount * HOURS_PER_YEAR, "hourly"
    if amount < monthly:
        return amount * 12, "monthly"
    return amount, "annual"


def salary_stats(postings: list[dict], currency: str, min_n: int = 5) -> dict:
    values: list[tuple[float, str]] = []
    audit = {"total": len(postings), "disclosed": 0, "predicted_excluded": 0,
             "missing": 0, "converted_hourly": 0, "converted_monthly": 0}
    for p in postings:
        lo, hi = p.get("salary_min"), p.get("salary_max")
        if lo is None and hi is None:
            audit["missing"] += 1
            continue
        if p.get("salary_predicted"):
            audit["predicted_excluded"] += 1
            continue
        mid = ((lo or hi) + (hi or lo)) / 2
        if mid <= 0:
            audit["missing"] += 1
            continue
        annual, period = annualise(mid, currency)
        if period != "annual":
            audit[f"converted_{period}"] += 1
        audit["disclosed"] += 1
        values.append((annual, p["id"]))

    out = {"currency": currency, "period": "annual", "audit": audit,
           "disclosure_rate": round(audit["disclosed"] / len(postings), 3) if postings else 0.0,
           "evidence_ids": [pid for _, pid in values]}
    if len(values) >= min_n:
        nums = sorted(v for v, _ in values)
        q1, med, q3 = statistics.quantiles(nums, n=4, method="inclusive")
        out.update(p25=round(q1), median=round(med), p75=round(q3), n=len(nums),
                   dispersion=round((q3 - q1) / med, 2) if med else None)
    else:
        out.update(p25=None, median=None, p75=None, n=len(values), dispersion=None)
    return out
