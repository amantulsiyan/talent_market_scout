# Talent Market Scout Agent

A human-in-the-loop agent built with **LangGraph + LangChain**. It turns a hiring request
("Data Analyst, Bangalore") into an evidence-backed market brief: how many jobs are open, what they
pay, which skills employers want, and how hard the role will be to hire. Every number in the brief
traces back to real postings from the Adzuna jobs API.

## What it does
1. **Intake.** Parses free text into a typed request (role, location, country, seniority, currency).
2. **Clarify (pause).** If the role or location is ambiguous ("Engineer, Texas"), the graph pauses with
   `interrupt()`, shows 1–3 questions with clickable options, and resumes with `Command(resume=...)`.
3. **Plan + approve (pause).** Drafts a search plan (title variants, location, date range, target),
   which the user can approve or edit before any API spend.
4. **Fetch.** The model calls the `search_jobs` tool (Adzuna) to decide which titles and pages to
   fetch. Results are deduplicated and filtered for relevance.
5. **Enough postings?** If fewer than 30, the agent broadens the search and fetches again, at most
   twice, then continues and says so in the brief.
6. **Analyse.** Stats are computed in Python. Skills are extracted by the LLM in parallel batches of 50
   (LangGraph `Send`) and then merged.
7. **Brief.** A Pydantic `MarketBrief` is produced as JSON and Markdown.

## Quick start
```bash
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # fill OPENAI_API_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY
python cli.py "Engineer, Texas"   # terminal: answers the pauses interactively
pytest -q                         # 15 tests, no API keys needed
```

**Web app (React + FastAPI)**, in two terminals:
```bash
uvicorn api.main:app --port 8000                  # API
cd web && npm install && npm run dev              # UI at http://localhost:5173 (proxies /api to :8000)
```
`app.py` is an older single-file Streamlit UI, kept as a fallback (`streamlit run app.py`).

### Architecture of the web app
```
React (Vite, TS, Tailwind) ──POST /api/runs──────────▶ FastAPI ──▶ LangGraph graph
        ▲                  ──POST /api/runs/{id}/resume─▶    │        │
        └──── NDJSON stream: node · interrupt · done ◀───────┘   checkpointer (Postgres)
```
- `POST /api/runs` starts a run and streams one JSON line per graph step (`stream_mode="updates"`),
  ending with an `interrupt` event (the pause payload) or a `done` event (the brief plus the evidence
  postings).
- `POST /api/runs/{thread_id}/resume` sends `Command(resume=value)` on the same thread. Because the
  state lives in the checkpointer, a pause survives API restarts.
- `GET /api/runs/{thread_id}`, `GET /api/health` and `GET /api/graph` are also available. The rate
  limit is `RUNS_PER_HOUR` per IP, and CORS origins come from `FRONTEND_ORIGINS`.
- Frontend components (`web/src/components`): `RequestForm`, `ClarifyCard` (first pause), `PlanCard`
  (second pause, editable), `Trace` (live node stream) and `BriefView` (outlook, stats, skills, insights
  with expandable evidence links, run notes, JSON/Markdown download).
Adzuna keys are free at https://developer.adzuna.com. Optional settings: `GROQ_API_KEY` (cross-provider
fallback), `DATABASE_URL` (Postgres/Neon for a persistent checkpointer and store; without it, in-memory
versions are used), and `MODEL_SMART` / `MODEL_FAST`.

CLI options: `--auto-approve` skips the plan pause, `--out DIR` saves `brief.json`, `brief.md` and
`questions.md`, and `--user NAME` sets the key for remembered preferences.
Failure injection for demos: set `SCOUT_SIMULATE=429`, `timeout` or `empty`.

## Graph
```mermaid
graph TD
  START --> intake --> assess_clarity
  assess_clarity -.clear.-> plan_search
  assess_clarity -.ambiguous.-> clarify["clarify ⏸ interrupt"] --> assess_clarity
  plan_search --> approve_plan["approve_plan ⏸ interrupt"] --> fetch_postings
  fetch_postings --> dedupe_filter
  dedupe_filter -.too few & retries left.-> broaden --> fetch_postings
  dedupe_filter -.enough / retries used.-> compute_stats
  compute_stats -.Send per 50 postings.-> analyse_batch --> merge_skills
  compute_stats -.no postings.-> merge_skills
  merge_skills --> write_brief --> render --> END
```
All routing happens in conditional edges (`route_clarity`, `route_enough`, `fan_out`). Nodes only
update state.

## State (`scout/state.py`)
| Field | Type / reducer | Written by | Why |
|---|---|---|---|
| `raw_request` | str | input | The user's original text, kept for re-checking clarity |
| `user_id` | str | input | Namespace for long-term preferences in the Store |
| `auto_approve` | bool | input | Skip the plan-approval pause |
| `request` | dict (HiringRequest) | intake, assess_clarity | Canonical role, location, country, currency |
| `clarity` | dict (ClarityCheck) | assess_clarity | Routing flag plus the questions to ask |
| `clarification_qa` | list, `add` | clarify | Every question and answer, for run notes |
| `clarify_rounds` | int | clarify | Caps clarification at 2 rounds |
| `assumptions` | list, `add` | several | Every assumption made, surfaced in the brief |
| `search_plan` | dict (SearchPlan) | plan_search, approve_plan, broaden | Current search parameters |
| `fetch_attempts` | int | fetch_postings | 1 = first fetch, 2–3 = broadened retries |
| `raw_postings` | list, `add` | fetch_postings | All postings across attempts (audit) |
| `postings` | list | dedupe_filter | Deduplicated, relevant postings that get analysed |
| `broaden_log` | list, `add` | broaden | What was loosened and why |
| `api_errors` | list, `add` | fetch_postings | Rate limits, timeouts and errors, reported in the brief |
| `stats` | dict | compute_stats | All numbers in the brief |
| `batch_results` | list, `add` | analyse_batch (parallel) | Per-batch skills; the reducer merges `Send` outputs |
| `skills` | dict | merge_skills | Canonical skill → {count, evidence_ids} |
| `llm_notes` | list, `add` | several | Fallbacks used and skill merges |
| `brief`, `brief_markdown` | dict, str | write_brief, render | Final output |

## Design decisions
- **The LLM writes words; code computes numbers.** Counts, recency, top employers, salary median/IQR,
  disclosure rate and skill counts all come from `scout/stats.py` and `scout/salary.py`. The brief
  prompt receives those stats and must only cite them. Each insight carries `posting_count` and
  `evidence_ids`, which the UI shows as links to the postings.
- **Confidence tags are set by rules in code** (`scout/outlook.py`), not by the LLM, based on the number
  of postings behind an insight:

  | Tag | Rule | Reasoning |
  |---|---|---|
  | High | n ≥ 30 | Large enough that one employer or outlier can't swing the figure |
  | Medium | 10 ≤ n < 30 | Directionally useful; share with a caveat |
  | Low | n < 10 | Anecdotal |

  Salary insights drop one level when the spread is wide (IQR/median > 0.6). A salary band needs at
  least 5 disclosed salaries.
- **Hiring outlook** is a score from 0 to 5 built from transparent signals: volume (≥30: +1, ≥100: +2),
  ≥30 unique employers (+1), ≥40% posted in the last 7 days (+1), ≥40% senior titles (+1).
  A score ≥4 means Hard to fill, 2–3 means Competitive, and 0–1 means Favourable. The LLM only writes
  the one-line reason.
- **Salary normalisation:** each salary's midpoint is converted to an annual figure. The period is
  inferred from the size of the amount (thresholds per currency in `salary.py`): hourly ×2080,
  monthly ×12. Adzuna's *predicted* salaries are excluded, because they are estimates, not employer
  data. Every conversion and exclusion is counted in the run notes' salary audit. Pay is reported in the
  country's currency, with no FX conversion.
- **Skills** are extracted per posting, kept only if they actually appear in that posting's text
  (a grounding check), canonicalised by an alias map and then an LLM clustering pass
  ("Postgres" → "PostgreSQL"), and counted once per posting.
- **Dedupe** works on three keys: Adzuna id, then (title, company, location), then (company, opening
  description text). The third collapses one employer's templated reposts.
- **Broadening ladder** (deterministic, logged): (1) drop seniority, widen to 60 days, add the generic
  head title; (2) widen to the whole country and 90 days.
- **Models:** `MODEL_SMART` handles clarify, plan and brief, where judgment matters. `MODEL_FAST`
  handles intake and batch skill extraction, which are high volume. If a call fails, the chain is:
  retry with the validation error → the other OpenAI tier → Groq → a deterministic fallback
  (e.g. a template brief built from the stats). A run never crashes because of the LLM.
- **Persistence:** a checkpointer (Postgres if `DATABASE_URL` is set, otherwise `MemorySaver`) keeps
  paused runs resumable on the same `thread_id`. A LangGraph Store remembers each user's currency
  preference across runs.

## Edge cases
| Case | Handling |
|---|---|
| More than 200 postings | Batched 50 per `Send` worker in parallel; merge reducer (tested with 300) |
| Niche role or small location | Broadens twice, then continues; confidence drops; brief says so |
| Vague request or vague answer | Clarify loop, max 2 rounds, then proceeds on stated assumptions |
| Hourly, monthly or missing pay | Annualised, or excluded and counted in the salary audit |
| Adzuna 429, timeouts, errors | 3 retries with backoff, errors returned as data, logged in run notes |
| Unsupported country | Detected; the brief explains instead of crashing |
| LLM down or malformed output | Fallback chain, then deterministic output |

## Project layout
```
api/main.py       FastAPI: streaming run/resume endpoints around the graph
web/              React + TypeScript + Tailwind frontend (Vite)
app.py            Streamlit fallback UI
cli.py            Terminal runner; generates samples/
scout/graph.py    StateGraph wiring
scout/state.py    Typed state       scout/schemas.py  Pydantic models
scout/nodes/      intake (+clarify), search (plan/approve/fetch/dedupe/broaden), analyse, brief
scout/tools/      adzuna.py (@tool)
scout/stats.py, salary.py, skills_alias.py, outlook.py, prompts.py, llm.py, persistence.py
samples/          clear_data_analyst_bangalore/, ambiguous_engineer_texas/
tests/            unit tests, graph tests and API tests (fake LLM and fake jobs API)
```

## Known limitations
- **Adzuna descriptions are truncated** (~500 characters), so skill counts undercount real demand. Skill
  insights are usually tagged Low or Medium for this reason.
- **Demand-side only:** Adzuna has no candidate-supply data, so the hiring outlook is a demand-pressure
  proxy, not a true supply/demand ratio.
- **Salary disclosure is low** in some markets (e.g. about 8% in Bangalore), so salary bands there rest
  on few postings.
- Country inference without the LLM uses a small city/country list.
- The relevance filter is keyword-based on titles, so rare title wordings can be dropped.
