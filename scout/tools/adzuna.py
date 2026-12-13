"""Adzuna jobs API exposed as a LangChain tool.

Never raises: errors come back as data ({"error": ...}) so the agent can react
and the brief can report them. Retries with backoff on 429/5xx/timeouts.
Responses are cached in-process for 24h to protect the free quota.
"""
import time

import httpx
from langchain_core.tools import tool

from scout import config

_CACHE: dict[tuple, tuple[float, dict]] = {}
_TTL = 24 * 3600
BASE = "https://api.adzuna.com/v1/api/jobs/{country}/search/{page}"


def _normalize(r: dict) -> dict:
    return {
        "id": str(r.get("id", "")),
        "title": (r.get("title") or "").strip(),
        "company": ((r.get("company") or {}).get("display_name") or "Unknown").strip(),
        "location": (r.get("location") or {}).get("display_name") or "",
        "created": r.get("created") or "",
        "description": (r.get("description") or "").strip(),
        "salary_min": r.get("salary_min"),
        "salary_max": r.get("salary_max"),
        "salary_predicted": str(r.get("salary_is_predicted", "0")) == "1",
        "contract_time": r.get("contract_time"),
        "category": (r.get("category") or {}).get("label"),
        "url": r.get("redirect_url") or "",
    }


def fetch_page(country: str, what: str, where: str, page: int, max_days_old: int) -> dict:
    """Plain function (used by the tool and by tests)."""
    country = (country or "").lower()
    if country not in config.ADZUNA_COUNTRIES:
        return {"error": f"Country '{country}' is not supported by Adzuna", "postings": []}
    if config.SIMULATE == "empty":
        return {"postings": [], "total": 0}
    if not (config.ADZUNA_APP_ID and config.ADZUNA_APP_KEY):
        return {"error": "Adzuna credentials missing (ADZUNA_APP_ID/ADZUNA_APP_KEY)", "postings": []}

    key = (country, what.lower(), where.lower(), page, max_days_old)
    hit = _CACHE.get(key)
    if hit and time.time() - hit[0] < _TTL and config.SIMULATE not in ("429", "timeout"):
        return hit[1]

    params = {
        "app_id": config.ADZUNA_APP_ID, "app_key": config.ADZUNA_APP_KEY,
        "results_per_page": config.RESULTS_PER_PAGE, "what": what,
        "max_days_old": max_days_old, "content-type": "application/json",
    }
    if where:
        params["where"] = where

    last = ""
    for attempt in range(3):
        try:
            if config.SIMULATE == "429":
                raise httpx.HTTPStatusError("simulated 429", request=None,
                                            response=httpx.Response(429))
            if config.SIMULATE == "timeout":
                raise httpx.ReadTimeout("simulated timeout")
            resp = httpx.get(BASE.format(country=country, page=page), params=params, timeout=20)
            if resp.status_code in (429, 500, 502, 503, 504):
                raise httpx.HTTPStatusError(str(resp.status_code), request=resp.request, response=resp)
            if resp.status_code >= 400:
                return {"error": f"Adzuna HTTP {resp.status_code}: {resp.text[:200]}", "postings": []}
            data = resp.json()
            out = {"postings": [_normalize(r) for r in data.get("results", [])],
                   "total": data.get("count", 0)}
            _CACHE[key] = (time.time(), out)
            return out
        except (httpx.HTTPStatusError, httpx.TransportError) as e:
            code = getattr(getattr(e, "response", None), "status_code", None)
            last = f"Adzuna {'HTTP ' + str(code) if code else type(e).__name__} on '{what}' p{page}"
            time.sleep(min(2 ** attempt, 4) if not config.SIMULATE else 0)
        except ValueError as e:
            return {"error": f"Adzuna returned invalid JSON: {e}", "postings": []}
    return {"error": f"{last} (gave up after 3 attempts)", "postings": []}


@tool
def search_jobs(what: str, country_code: str, where: str = "", page: int = 1,
                max_days_old: int = 30) -> dict:
    """Search real job postings on Adzuna.

    Args:
        what: job title / keywords, e.g. "data analyst".
        country_code: lowercase country code, e.g. "in", "us", "gb".
        where: city or region inside the country; empty string searches the whole country.
        page: 1-based results page (50 postings per page).
        max_days_old: only postings created in the last N days.
    """
    return fetch_page(country_code, what, where, page, max_days_old)
