<div align="center">

# 🔭 Talent Market Scout

**A human-in-the-loop LangGraph agent that gives recruiters an evidence-backed hiring-market brief for any role and city.**

Type `"Data Analyst, Bangalore"` and get open roles, pay, in-demand skills and how hard the role will be to fill.
Every number links to a real posting.

[![CI](https://github.com/amantulsiyan/talent_market_scout/actions/workflows/ci.yml/badge.svg)](https://github.com/amantulsiyan/talent_market_scout/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)](https://www.python.org)
[![LangGraph](https://img.shields.io/badge/LangGraph-agent-1C3C3C?logo=langchain&logoColor=white)](https://langchain-ai.github.io/langgraph/)
[![FastAPI](https://img.shields.io/badge/FastAPI-streaming-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-Vite%20%2B%20TS-61DAFB?logo=react&logoColor=black)](https://vite.dev)
[![Postgres](https://img.shields.io/badge/Postgres-checkpointer-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)

### [▶ Try the live app](https://talent-market-scout-snowy.vercel.app) · [🎥 Watch the demo](DEMO_VIDEO_URL)

[Quick start](#-quick-start) · [Development](#-development) · [Architecture](#-architecture) · [Design decisions](#-design-decisions) · [Edge cases](#-edge-cases) · [Limitations](#-known-limitations)

</div>

![Talent Market Scout web app showing a finished market brief for "Software Engineer, Austin, Texas": hiring difficulty, postings analysed, median pay, top skills, findings with confidence tags and source links, the run progress and recent briefs](docs/web-app.png)

<sub>A finished brief for "Software Engineer, Austin, Texas" in the web app (14 Dec 2026). Each finding's <b>Show sources</b> link opens the postings behind it.</sub>

---

## ✨ Highlights

| | |
|---|---|
| ⏸️ **Pauses for a human** | Ambiguous requests trigger clarifying questions, and no API calls are made until you approve the search plan. Both pauses use LangGraph's `interrupt()`. |
| 📊 **Code computes the numbers** | The LLM writes prose only. Counts, salary bands, confidence tags and the hiring outlook all come from plain, tested Python. |
| 🔗 **Every claim has evidence** | Each insight carries `posting_count` and `evidence_ids`, and the UI turns those into links to the source postings. The links carry into the downloads too. |
| ⚡ **Parallel analysis** | Skill extraction fans out in batches of 50 through `Send` and a reducer merges the results. It has been tested with 300 postings. |
| 🛟 **LLM failures don't stop a run** | Failed calls go through retry → the other OpenAI tier → Groq → a deterministic fallback. |
| 💾 **Survives restarts** | A Postgres checkpointer keeps paused runs resumable on the same `thread_id`. |

---

## 🚀 Quick start

Requires Python 3.11+ and, for the web UI, Node.js 20.19+ or 22.12+ (Vite 8's minimum). Windows (PowerShell):

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env         # then fill OPENAI_API_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY
```

macOS / Linux:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                # then fill OPENAI_API_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY
```

**Terminal** (it asks you to answer the pauses as they come up):

```bash
python cli.py "Engineer, Texas"
```

The finished brief prints as Markdown. Example output from this command and a clear request:
[`samples/ambiguous_engineer_texas/brief.md`](samples/ambiguous_engineer_texas/brief.md) ·
[`samples/clear_data_analyst_bangalore/brief.md`](samples/clear_data_analyst_bangalore/brief.md).

**Web app** (React + FastAPI) needs two terminals:

```bash
uvicorn api.main:app --port 8000                 # API
cd web; npm install; npm run dev                 # UI → http://localhost:5173  (proxies /api → :8000)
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
| `MODEL_SMART` / `MODEL_FAST` | *Optional.* Model overrides (`.env.example`: `gpt-4.1` / `gpt-4.1-mini`) |
| `GROQ_MODEL` | *Optional.* Model used on the Groq fallback |
| `LANGSMITH_TRACING`, `LANGSMITH_API_KEY` | *Optional.* LangSmith tracing |
| `RUNS_PER_HOUR` | Per-IP rate limit on the API (`.env.example`: 5) |
| `FRONTEND_ORIGINS` | CORS allow-list |
| `SCOUT_SIMULATE` | Failure injection for demos: `429`, `timeout` or `empty` |

| CLI flag | Effect |
|---|---|
| `--auto-approve` | Skip the plan-approval pause |
| `--out DIR` | Write `brief.json` (with the same `sources` map as the web download), `brief.md` and `questions.md` |
| `--user NAME` | Key used to remember preferences between runs (default `cli-user`) |

</details>

<details>
<summary><b>Telegram bot (optional)</b></summary>

The same graph also runs from a Telegram chat, through a webhook on the API (`api/telegram.py`).
Send `Engineer, Texas`, and clarifying questions come back as buttons. Tap one, or type your own answer, and the run
resumes with `Command(resume=...)` on the same thread. The reply is a short summary with `brief.md` and `brief.json` attached.

1. Message [@BotFather](https://t.me/BotFather), send `/newbot`, and copy the token.
2. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (any random string) on the API.
3. Register the webhook once:
   ```
   https://api.telegram.org/bot<TOKEN>/setWebhook?url=<API_URL>/api/telegram&secret_token=<SECRET>
   ```

Requests without the secret header are rejected. The run limit applies per chat. Plan review is skipped in chat.

</details>

---

## 🛠 Development

**Tests** need no API keys (fake LLM and fake jobs API). [CI](.github/workflows/ci.yml) runs them, plus the web build, on every push and pull request:

```bash
pytest -q
```

**Evals** score the live agent on 30 labelled requests in [`evals/cases.jsonl`](evals/cases.jsonl)
(15 that should get a clarifying question, 15 that should not). They need the API keys:

```bash
python -m evals.run               # clarify precision / recall (LLM only)
python -m evals.run --grounding   # also runs 5 full briefs and checks every number traces to the stats
```

Last clarify run (14 Dec 2026, `gpt-4.1`): 29/30 correct, precision 0.94, recall 1.00. The one miss: the agent asked about
"Salesforce Administrator, remote, United States", which is specific enough to search.
Last grounding run (same day): 5/5 live briefs had every number traceable to the computed stats.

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
7. **Brief.** The result is a Pydantic `MarketBrief`, rendered as JSON and Markdown. The Markdown lists up to three source postings under each insight, linked to the original job ad.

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
- `Alert`: dismissible error and warning banners
- `ClarifyCard`: the first pause
- `PlanCard`: the second pause, editable
- `Trace`: the live node stream
- `BriefView`: outlook, stats, skills, insights with expandable evidence, run notes, and JSON/Markdown download. The JSON download adds a `sources` map from each cited posting ID to its title, company, location and URL

<details>
<summary><b>🗂 Graph state (<code>scout/state.py</code>)</b></summary>

| Field | Type / reducer | Written by | Why |
|---|---|---|---|
| `raw_request` | str | input | The original text, kept for re-checking clarity |
| `user_id` | str | input | Namespace for long-term preferences in the Store (the shared `guest` id used by the web app gets none) |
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

- **The LLM writes words; code computes numbers.** Stats come from `scout/stats.py` and `scout/salary.py`, and the brief prompt may cite only those.
- **Confidence is a rule, not a model opinion:** High for n ≥ 30, Medium for 10–29, Low below 10 (`scout/outlook.py`).
- **The hiring outlook is a 0–5 score** from volume, employer count, recency and seniority, with every input visible.
- **Salaries are annualised in local currency**, Adzuna's predicted salaries are excluded, and every conversion is audited.
- **Skills must appear in the posting text**, then are canonicalised and counted once per posting.
- **LLM failures fall back** through retry → other OpenAI tier → Groq → a deterministic template brief.

Thresholds, the dedupe keys, the broadening ladder and the reasoning behind each choice are in [WRITEUP.md → Design decisions](WRITEUP.md#design-decisions).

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
├── api/telegram.py      Telegram webhook: same graph, pauses as inline buttons
├── web/                 React + TypeScript + Tailwind frontend (Vite)
├── app.py               Streamlit fallback UI
├── cli.py               Terminal runner; generates samples/
├── scout/
│   ├── graph.py         StateGraph wiring
│   ├── state.py         Typed state
│   ├── schemas.py       Pydantic models
│   ├── nodes/           intake (+clarify) · search (plan/approve/fetch/dedupe/broaden) · analyse · brief
│   ├── tools/adzuna.py  @tool wrapper for the jobs API
│   ├── config.py        env settings and tunable thresholds
│   └── stats.py · salary.py · skills_alias.py · outlook.py · prompts.py · llm.py · persistence.py
├── samples/             clear_data_analyst_bangalore/ · ambiguous_engineer_texas/
├── evals/               labelled requests, clarify and grounding scorers, live runner
├── tests/               unit, graph and API tests (fake LLM and fake jobs API)
└── docs/                architecture diagram, web app screenshot
```

---

## ⚠️ Known limitations

- **Truncated descriptions.** Adzuna returns about 500 characters per posting, so skill counts undercount real demand. Skill insights usually come out as Low or Medium confidence.
- **Demand side only.** Adzuna has no data on candidate supply, so the outlook measures demand pressure rather than a true supply/demand ratio.
- **Low salary disclosure** in some markets (about 8% in Bangalore), so salary bands there rest on few postings.
- **Country inference without the LLM** relies on a small city/country list.
- **Keyword-based relevance filter** on titles, so postings with unusual title wording can be dropped.

---

## 📄 License

[MIT](LICENSE)
