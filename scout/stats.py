"""Deterministic market statistics. No LLM here: every number is traceable."""
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone

from scout.salary import salary_stats

SENIOR_RE = re.compile(r"\b(senior|sr\.?|lead|principal|staff|head|manager|director)\b", re.I)


def _age_days(created: str, now: datetime) -> int | None:
    try:
        dt = datetime.fromisoformat(created.replace("Z", "+00:00"))
        return max(0, (now - dt).days)
    except (ValueError, AttributeError):
        return None


LEGAL_SUFFIXES = {"inc", "incorporated", "llc", "llp", "ltd", "limited", "pvt", "private", "plc", "corp",
                  "corporation", "co", "company", "gmbh", "ag", "sa", "bv", "pty", "the"}


def company_key(name: str) -> str:
    """'Ryder System, Inc.' -> 'ryder system'; legal suffixes and punctuation dropped."""
    words = re.findall(r"[a-z0-9&]+", name.lower())
    while words and words[-1] in LEGAL_SUFFIXES:
        words.pop()
    if words and words[0] == "the":
        words.pop(0)
    return " ".join(words) or name.lower().strip()


def employer_groups(names: list[str]) -> dict[str, str]:
    """Map each raw company name to one display name, merging near-duplicates.

    Two names merge when their keys match after dropping legal suffixes, or when one key is a
    whole-word prefix of the other ('Ryder' and 'Ryder System'). The prefix rule needs the shorter
    key to be at least 4 letters, so 'AB' never swallows 'AB InBev'. The display name is the
    most frequent raw spelling in the group."""
    keys = Counter(company_key(n) for n in names if n and n.lower() != "unknown")
    root: dict[str, str] = {}
    for k in sorted(keys, key=len):  # shortest first, so prefixes become the roots
        root[k] = next((r for r in root.values() if len(r) >= 4 and k.startswith(r + " ")), k)
    spellings: dict[str, Counter] = defaultdict(Counter)
    for n in names:
        spellings[root.get(company_key(n), company_key(n))][n] += 1
    display = {r: c.most_common(1)[0][0] for r, c in spellings.items()}
    return {n: display[root.get(company_key(n), company_key(n))] for n in set(names)}


def dedupe(postings: list[dict]) -> tuple[list[dict], int]:
    """Dedupe by Adzuna id, then by normalized (title, company, location), then by
    (company, description opening) to collapse one employer's templated reposts."""
    seen_ids, seen_keys, seen_text, out = set(), set(), set(), []
    for p in postings:
        company = company_key(p["company"])
        key = (re.sub(r"\W+", " ", p["title"].lower()).strip(), company, p["location"].lower())
        desc = re.sub(r"\W+", " ", p.get("description", "").lower()).strip()[:200]
        text_key = (company, desc) if len(desc) > 60 else None
        if p["id"] in seen_ids or key in seen_keys or (text_key and text_key in seen_text):
            continue
        seen_ids.add(p["id"])
        seen_keys.add(key)
        if text_key:
            seen_text.add(text_key)
        out.append(p)
    return out, len(postings) - len(out)


def is_relevant(posting: dict, title_variants: list[str]) -> bool:
    """Cheap relevance filter: title shares a meaningful word with a search variant."""
    stop = {"and", "of", "the", "for", "in", "a", "senior", "junior", "sr", "jr", "lead", "i", "ii", "iii"}
    words = {w for v in title_variants for w in re.findall(r"[a-z0-9+#]+", v.lower())} - stop
    title = set(re.findall(r"[a-z0-9+#]+", posting["title"].lower()))
    return bool(words & title) if words else True


def compute_stats(postings: list[dict], currency: str) -> dict:
    now = datetime.now(timezone.utc)
    ages = [(_age_days(p["created"], now), p["id"]) for p in postings]
    buckets = {"0-7d": 0, "8-14d": 0, "15-30d": 0, "31d+": 0, "unknown": 0}
    for a, _ in ages:
        if a is None:
            buckets["unknown"] += 1
        elif a <= 7:
            buckets["0-7d"] += 1
        elif a <= 14:
            buckets["8-14d"] += 1
        elif a <= 30:
            buckets["15-30d"] += 1
        else:
            buckets["31d+"] += 1

    canon = employer_groups([p["company"] for p in postings])
    by_company: dict[str, list[str]] = defaultdict(list)
    for p in postings:
        by_company[canon[p["company"]]].append(p["id"])
    top = sorted(by_company.items(), key=lambda kv: -len(kv[1]))[:10]

    senior_ids = [p["id"] for p in postings if SENIOR_RE.search(p["title"])]
    contract = Counter((p.get("contract_time") or "unspecified") for p in postings)
    n = len(postings)
    return {
        "postings": n,
        "unique_employers": len(by_company),
        "recency": buckets,
        "recent_7d_share": round(buckets["0-7d"] / n, 3) if n else 0.0,
        "recent_ids": [pid for a, pid in ages if a is not None and a <= 7],
        "top_employers": [{"company": c, "postings": len(ids), "evidence_ids": ids[:20]} for c, ids in top],
        "senior_share": round(len(senior_ids) / n, 3) if n else 0.0,
        "senior_ids": senior_ids,
        "contract_mix": dict(contract),
        "salary": salary_stats(postings, currency),
        "all_ids": [p["id"] for p in postings],
    }
