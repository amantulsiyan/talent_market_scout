<div align="center">

# 🔭 Talent Market Scout

**A human-in-the-loop hiring-market agent built on LangGraph.**

Type `"Data Analyst, Bangalore"` and get back an evidence-backed market brief covering open roles, pay, in-demand skills and how hard the role will be to fill.
Every number in it links to a real posting.

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-agent-1C3C3C?logo=langchain&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-streaming-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-Vite%20%2B%20TS-61DAFB?logo=react&logoColor=black)
![Postgres](https://img.shields.io/badge/Postgres-checkpointer-4169E1?logo=postgresql&logoColor=white)
![Tests](https://img.shields.io/badge/tests-15%20passing-brightgreen)

### [▶ Try the live app](https://talent-market-scout-snowy.vercel.app)

[Quick start](#-quick-start) · [Architecture](#-architecture) · [Design decisions](#-design-decisions) · [Edge cases](#-edge-cases) · [Limitations](#-known-limitations)

</div>

---

## ✨ Highlights

| | |
|---|---|
| ⏸️ **Pauses for a human** | Ambiguous requests trigger clarifying questions, and no API calls are made until you approve the search plan. Both pauses use LangGraph's `interrupt()`. |
| 📊 **Code computes the numbers** | The LLM writes prose only. Counts, salary bands, confidence tags and the hiring outlook all come from plain, tested Python. |
| 🔗 **Every claim has evidence** | Each insight carries `posting_count` and `evidence_ids`, and the UI turns those into links to the source postings. |
| ⚡ **Parallel analysis** | Skill extraction fans out in batches of 50 through `Send` and a reducer merges the results. It has been tested with 300 postings. |
| 🛟 **LLM failures don't stop a run** | Failed calls go through retry → the other OpenAI tier → Groq → a deterministic fallback. |
| 💾 **Survives restarts** | A Postgres checkpointer keeps paused runs resumable on the same `thread_id`. |

---

## 🚀 Quick start

```bash
python -m venv .venv
.venv\Scripts\activate              # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                # OPENAI_API_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY
```

**Terminal** (it asks you to answer the pauses as they come up):

```bash
python cli.py "Engineer, Texas"
```

**Web app** (React + FastAPI) needs two terminals:

```bash
uvicorn api.main:app --port 8000                 # API
cd web && npm install && npm run dev             # UI → http://localhost:5173  (proxies /api → :8000)
```

**Tests** need no API keys:

```bash
pytest -q
```

> [!TIP]
> Adzuna keys are free at [developer.adzuna.com](https://developer.adzuna.com).
> `app.py` is an older single-file Streamlit UI kept as a fallback (`streamlit run app.py`).

<details>
<summary><b>⚙️ Configuration & CLI flags</b></summary>

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Primary LLM provider |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Jobs data |
| `GROQ_API_KEY` | *Optional.* Fallback provider when OpenAI fails |
| `DATABASE_URL` | *Optional.* Postgres/Neon for a persistent checkpointer and store. Without it, in-memory versions are used |
| `MODEL_SMART` / `MODEL_FAST` | *Optional.* Model overrides |
| `RUNS_PER_HOUR` | Per-IP rate limit on the API |
| `FRONTEND_ORIGINS` | CORS allow-list |
| `SCOUT_SIMULATE` | Failure injection for demos: `429`, `timeout` or `empty` |

| CLI flag | Effect |
|---|---|
| `--auto-approve` | Skip the plan-approval pause |
| `--out DIR` | Write `brief.json`, `brief.md` and `questions.md` |
| `--user NAME` | Key used to remember preferences between runs |

</details>

---

## 🏗 Architecture

![Architecture](docs/architecture.png)

<sub>Editable source on <a href="https://app.eraser.io/workspace/bbE31flW91g68Ff6HLfs">Eraser</a>.</sub>

### How a run flows

1. **Intake.** Free text is parsed into a typed `HiringRequest` with role, location, country, seniority and currency.
2. **Clarify ⏸** If the request is ambiguous (`"Engineer, Texas"`), the graph pauses with 1–3 multiple-choice questions and resumes via `Command(resume=...)`.
3. **Plan & approve ⏸** The agent drafts a search plan (title variants, location, date range, target count), which you can approve or edit before any API calls are made.
4. **Fetch.** The model calls the `search_jobs` tool. Results are deduplicated and filtered for relevance.
5. **Enough postings?** If there are fewer than 30, the agent broadens the search and tries again, at most twice. If it still falls short, it continues and says so in the brief.
6. **Analyse.** Stats are computed in Python, and skills are extracted by the LLM in parallel batches of 50.
7. **Brief.** The result is a Pydantic `MarketBrief`, rendered as JSON and Markdown.

<details>
<summary><b>🧭 Graph definition (Mermaid)</b></summary>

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

All routing happens in conditional edges (`route_clarity`, `route_enough`, `fan_out`). Nodes only update state.

</details>

### API surface

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/runs` | Starts a run and streams NDJSON, one line per graph step (`stream_mode="updates"`). The stream ends with an `interrupt` event or a `done` event (the brief plus the evidence postings). |
| `POST` | `/api/runs/{thread_id}/resume` | Sends `Command(resume=value)` on the same thread. Because state lives in the checkpointer, this works after an API restart. |
| `GET` | `/api/runs/{thread_id}` | Current state of a run |
| `GET` | `/api/health` · `/api/graph` | Health check · graph structure |

**Frontend** (`web/src/components`):

- `RequestForm`
- `ClarifyCard`: the first pause
- `PlanCard`: the second pause, editable
- `Trace`: the live node stream
- `BriefView`: outlook, stats, skills, insights with expandable evidence, run notes, and JSON/Markdown download

<details>
<summary><b>🗂 Graph state (<code>scout/state.py</code>)</b></summary>

| Field | Type / reducer | Written by | Why |
|---|---|---|---|
| `raw_request` | str | input | The original text, kept for re-checking clarity |
| `user_id` | str | input | Namespace for long-term preferences in the Store |
| `auto_approve` | bool | input | Skips the plan-approval pause |
| `request` | dict (HiringRequest) | intake, assess_clarity | Canonical role, location, country and currency |
| `clarity` | dict (ClarityCheck) | assess_clarity | Routing flag plus the questions to ask |
| `clarification_qa` | list, `add` | clarify | Every question and answer, for the run notes |
| `clarify_rounds` | int | clarify | Caps clarification at 2 rounds |
| `assumptions` | list, `add` | several | Every assumption made, shown in the brief |
| `search_plan` | dict (SearchPlan) | plan_search, approve_plan, broaden | Current search parameters |
| `fetch_attempts` | int | fetch_postings | 1 = first fetch, 2–3 = broadened retries |
| `raw_postings` | list, `add` | fetch_postings | All postings across attempts, for audit |
| `postings` | list | dedupe_filter | The deduplicated, relevant postings that get analysed |
| `broaden_log` | list, `add` | broaden | What was loosened, and why |
| `api_errors` | list, `add` | fetch_postings | Rate limits, timeouts and errors, reported in the brief |
| `stats` | dict | compute_stats | Every number in the brief |
| `batch_results` | list, `add` | analyse_batch | Skills from each batch. The reducer merges the `Send` outputs |
| `skills` | dict | merge_skills | Canonical skill → {count, evidence_ids} |
| `llm_notes` | list, `add` | several | Fallbacks used and skills merged |
| `brief`, `brief_markdown` | dict, str | write_brief, render | Final output |

</details>

---

## 🧠 Design decisions

### The LLM writes words; code computes numbers
Counts, recency, top employers, salary median and IQR, disclosure rate and skill counts all come from `scout/stats.py` and `scout/salary.py`. The brief prompt receives those stats and is told to cite only them.

### Confidence is set by rules in code, not by the model
`scout/outlook.py` tags each insight according to how many postings support it:

| Tag | Rule | Reasoning |
|---|---|---|
| 🟢 **High** | n ≥ 30 | Large enough that one employer or outlier can't swing the figure |
| 🟡 **Medium** | 10 ≤ n < 30 | Shows the direction; share it with a caveat |
| 🔴 **Low** | n < 10 | Anecdotal |

Salary insights drop one level when the spread is wide (IQR/median > 0.6). A salary band needs at least 5 disclosed salaries.

### The hiring outlook is a 0–5 score with visible inputs

| Signal | Points |
|---|---|
| Volume ≥ 30 / ≥ 100 | +1 / +2 |
| ≥ 30 unique employers | +1 |
| ≥ 40% posted in the last 7 days | +1 |
| ≥ 40% senior titles | +1 |

**≥ 4** → Hard to fill · **2–3** → Competitive · **0–1** → Favourable. The LLM writes only the one-line reason.

### Salary normalisation
Each salary's midpoint is annualised. The pay period is inferred from the size of the amount, with thresholds per currency: hourly ×2080, monthly ×12. Adzuna's *predicted* salaries are excluded because they are estimates, not employer data. Every conversion and exclusion is counted in the salary audit. Pay is reported in the local currency with no FX conversion.

### Skills are grounded in the posting text
A skill is kept only if it actually appears in that posting's text. Skills are then canonicalised with an alias map followed by an LLM clustering pass (`Postgres` → `PostgreSQL`), and counted once per posting.

### Dedupe and broadening
- **Dedupe** uses three keys in turn: Adzuna id, then `(title, company, location)`, then `(company, opening description text)`. The last key collapses one employer's templated reposts.
- **Broadening** follows a fixed, logged ladder:
  1. Drop seniority, widen to 60 days and add the generic head title.
  2. Widen to the whole country and 90 days.

### Model routing and fallbacks
`MODEL_SMART` handles clarify, plan and brief, where judgment matters. `MODEL_FAST` handles intake and batch skill extraction, which are high volume. When a call fails, the chain is:

```
retry with validation error → other OpenAI tier → Groq → deterministic fallback
```

The last step is a template brief built from the stats.

### Persistence
The checkpointer (Postgres when `DATABASE_URL` is set, otherwise `MemorySaver`) keeps paused runs resumable. A LangGraph Store remembers each user's currency preference between runs.

---

## 🧪 Edge cases

| Case | Handling |
|---|---|
| More than 200 postings | Split into batches of 50, each handled by a parallel `Send` worker and merged by a reducer (tested with 300) |
| Niche role or small location | Broadens twice, then continues with lower confidence, and the brief says so |
| Vague request or vague answer | Clarify loop of at most 2 rounds, then proceeds on assumptions it states |
| Hourly, monthly or missing pay | Annualised, or excluded and counted in the salary audit |
| Adzuna 429s, timeouts, errors | 3 retries with backoff. Errors are returned as data and logged in the run notes |
| Unsupported country | Detected, and the brief explains it instead of the run crashing |
| LLM down or malformed output | Fallback chain, then deterministic output |

---

## 📁 Project layout

```
.
├── api/main.py          FastAPI: streaming run/resume endpoints around the graph
├── web/                 React + TypeScript + Tailwind frontend (Vite)
├── app.py               Streamlit fallback UI
├── cli.py               Terminal runner; generates samples/
├── scout/
│   ├── graph.py         StateGraph wiring
│   ├── state.py         Typed state
│   ├── schemas.py       Pydantic models
│   ├── nodes/           intake (+clarify) · search (plan/approve/fetch/dedupe/broaden) · analyse · brief
│   ├── tools/adzuna.py  @tool wrapper for the jobs API
│   └── stats.py · salary.py · skills_alias.py · outlook.py · prompts.py · llm.py · persistence.py
├── samples/             clear_data_analyst_bangalore/ · ambiguous_engineer_texas/
├── tests/               unit, graph and API tests (fake LLM and fake jobs API)
└── docs/                architecture diagram
```

---

## ⚠️ Known limitations

- **Truncated descriptions.** Adzuna returns about 500 characters per posting, so skill counts undercount real demand. Skill insights usually come out as Low or Medium confidence.
- **Demand side only.** Adzuna has no data on candidate supply, so the outlook measures demand pressure rather than a true supply/demand ratio.
- **Low salary disclosure** in some markets (about 8% in Bangalore), so salary bands there rest on few postings.
- **Country inference without the LLM** relies on a small city/country list.
- **Keyword-based relevance filter** on titles, so postings with unusual title wording can be dropped.
