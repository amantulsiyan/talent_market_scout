# Talent Market Scout

[![CI](https://github.com/amantulsiyan/talent_market_scout/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/amantulsiyan/talent_market_scout/actions/workflows/ci.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/github/license/amantulsiyan/talent_market_scout)](LICENSE)

A human-in-the-loop LangGraph agent that turns a role and a city into an evidence-backed hiring-market brief.

**[Live app](https://talent-market-scout-snowy.vercel.app)** ·
**[Telegram bot](https://t.me/talent_master_scout_bot)** ·
**[Demo video](https://drive.google.com/file/d/1Et1G9ph5MoWtEkJkaggNQJ-Qyn74VfWX/view?usp=sharing)**

Type `Data Analyst, Bangalore` and get back how many roles are open, what they pay, which skills to lead the job ad
with, and how hard the role will be to fill. Every number is computed in code from real job postings, and every
finding links to the postings behind it.

![The web app showing a finished brief for "Software Engineer, Austin, Texas": hiring difficulty, postings analysed, median pay, top skills, findings with confidence tags and source links, live run progress and recent briefs](docs/web-app.png)

The live app needs no sign-in. The API runs on a free tier; if it has been idle, the first request can take up to
30 seconds while it wakes.

## Contents

- [Highlights](#highlights)
- [How it works](#how-it-works)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [HTTP API](#http-api)
- [Telegram bot](#telegram-bot)
- [Deployment](#deployment)
- [Testing and evaluation](#testing-and-evaluation)
- [Design decisions](#design-decisions)
- [Edge cases](#edge-cases)
- [Known limitations](#known-limitations)
- [Project layout](#project-layout)

## Highlights

- **Two human-in-the-loop pauses.** Ambiguous requests (`Engineer, Texas`) get one to three multiple-choice
  questions, and no jobs-API quota is spent until you approve or edit the search plan. Both pauses are LangGraph
  `interrupt()` calls, resumed with `Command(resume=...)` on the same thread.
- **The model writes words; code computes numbers.** Counts, salary bands, confidence levels and the hiring outlook
  come from plain, unit-tested Python. The brief prompt may only cite those values.
- **Every claim carries evidence.** Each finding has a `posting_count` and `evidence_ids`; the web app turns them into
  links to the source job ads, and the JSON and Markdown downloads keep them.
- **Pay is audited, not trusted.** Hourly and monthly rates are annualised, job-board estimates are excluded, and a
  band that is wildly off for the market (usually a units error at the source) is flagged instead of shown as fact.
- **Parallel analysis.** Skill extraction fans out in batches of 50 postings through `Send`, and a reducer merges the
  results. A test runs 300 postings through six batches.
- **Failures degrade, runs finish.** Jobs-API rate limits and timeouts are retried and reported in the brief. LLM
  calls fall back from one OpenAI model to the other, then to Groq, then to a deterministic brief.
- **Durable runs.** With `DATABASE_URL` set, a Postgres checkpointer keeps paused runs resumable across API restarts.
- **Three front ends, one graph.** A React web app, a terminal runner and a Telegram bot all drive the same compiled
  graph.

## How it works

1. **Intake.** The free-text request is parsed into a typed `HiringRequest`: role, location, country, seniority,
   currency.
2. **Clarify** ⏸. If the request is ambiguous, the graph pauses with one to three questions. After two rounds it stops
   asking and proceeds on assumptions, which it records.
3. **Plan and approve** ⏸. The agent drafts a search plan (title variants, location, date range). You approve it as
   is or edit any field.
4. **Fetch.** The model calls the `search_jobs` tool (Adzuna). Results are deduplicated and filtered to relevant
   titles.
5. **Enough postings?** Under 30, the agent broadens the search and fetches again, at most twice. If it still falls
   short, it continues and says so in the brief.
6. **Analyse.** Demand and pay statistics are computed in Python; skills are extracted by the LLM in parallel batches
   of 50, checked against the posting text, and merged under canonical names.
7. **Brief.** The result is a Pydantic `MarketBrief`, rendered as JSON and Markdown.

```mermaid
graph TD
  START --> intake --> assess_clarity
  assess_clarity -.clear.-> plan_search
  assess_clarity -.ambiguous.-> clarify["clarify ⏸ interrupt"] --> assess_clarity
  plan_search --> approve_plan["approve_plan ⏸ interrupt"] --> fetch_postings
  fetch_postings --> dedupe_filter
  dedupe_filter -.too few and retries left.-> broaden --> fetch_postings
  dedupe_filter -.enough, or retries used.-> compute_stats
  compute_stats -.Send per 50 postings.-> analyse_batch --> merge_skills
  compute_stats -.no postings.-> merge_skills
  merge_skills --> write_brief --> render --> END
```

All routing lives in three conditional edges (`route_clarity`, `route_enough`, `fan_out`); nodes only return state
updates. The full architecture diagram is in [`docs/architecture.png`](docs/architecture.png).

<details>
<summary><b>Graph state</b> (<code>scout/state.py</code>)</summary>

Fields that grow across retries or parallel workers use an `add` reducer, so nothing is overwritten and the brief can
report exactly what happened.

| Field | Type / reducer | Written by | Purpose |
|---|---|---|---|
| `raw_request` | str | input | The original text, kept for re-checking clarity |
| `user_id` | str | input | Namespace for saved preferences in the Store; the shared `guest` id gets none |
| `auto_approve` | bool | input | Skips the plan-approval pause |
| `request` | dict (`HiringRequest`) | intake, assess_clarity | Canonical role, location, country and currency |
| `clarity` | dict (`ClarityCheck`) | assess_clarity | Routing flag plus the questions to ask |
| `clarification_qa` | list, `add` | clarify | Every question and answer, for the run notes |
| `clarify_rounds` | int | clarify | Caps clarification at two rounds |
| `assumptions` | list, `add` | several | Every assumption made, shown in the brief |
| `search_plan` | dict (`SearchPlan`) | plan_search, approve_plan, broaden | Current search parameters |
| `fetch_attempts` | int | fetch_postings | 1 for the first fetch, 2–3 for broadened retries |
| `raw_postings` | list, `add` | fetch_postings | All postings across attempts, for audit |
| `postings` | list | dedupe_filter | The deduplicated, relevant postings that get analysed |
| `broaden_log` | list, `add` | broaden | What was loosened, and why |
| `api_errors` | list, `add` | fetch_postings | Rate limits, timeouts and errors, reported in the brief |
| `stats` | dict | compute_stats | Every number in the brief |
| `batch_results` | list, `add` | analyse_batch | Skills from each `Send` worker |
| `skills` | dict | merge_skills | Canonical skill → count and evidence IDs |
| `llm_notes` | list, `add` | several | Fallbacks used and skill variants merged |
| `brief`, `brief_markdown` | dict, str | write_brief, render | Final output |

</details>

## Quick start

**Prerequisites:** Python 3.11+, and for the web app Node.js 20.19+ or 22.12+ (Vite 8's minimum). You need an
[OpenAI API key](https://platform.openai.com/api-keys) and a free [Adzuna API key](https://developer.adzuna.com).
Postgres is optional; without it, runs are kept in memory.

### 1. Install

macOS / Linux:

```bash
git clone https://github.com/amantulsiyan/talent_market_scout.git
cd talent_market_scout
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # then set OPENAI_API_KEY, ADZUNA_APP_ID and ADZUNA_APP_KEY
```

Windows (PowerShell):

```powershell
git clone https://github.com/amantulsiyan/talent_market_scout.git
cd talent_market_scout
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env    # then set OPENAI_API_KEY, ADZUNA_APP_ID and ADZUNA_APP_KEY
```

### 2. Run it from the terminal

```bash
python cli.py "Data Analyst, Bangalore"
```

The CLI asks you to approve the search plan (press Enter), then prints the brief as Markdown:

```text
# Talent Market Brief: Data Analyst — Bangalore, India

The Bangalore market for Data Analysts is active, with 106 job postings from 84 unique employers ...

**Hiring outlook: Competitive** — The market is competitive due to high employer activity ...

## Insights

- **[High]** There are 106 Data Analyst job postings in Bangalore ... _(n=106, demand)_
  - [Data Analyst, Eurofins GSC IT DC](https://www.adzuna.in/details/...)
```

An ambiguous request such as `python cli.py "Engineer, Texas"` asks its clarifying questions first. Full outputs for
both requests, including the questions asked, are in [`samples/`](samples/).

| Flag | Effect |
|---|---|
| `--auto-approve` | Skip the plan-approval pause |
| `--out DIR` | Also write `brief.json` (with a `sources` map of every cited posting), `brief.md` and `questions.md` |
| `--user NAME` | Key for saved preferences between runs (default `cli-user`) |

### 3. Run the web app

Start the API and the front end in two terminals:

```bash
uvicorn api.main:app --port 8000
```

```bash
cd web
npm install
npm run dev
```

Open <http://localhost:5173>. In development, Vite proxies `/api` to port 8000, so no extra configuration is needed.

## Configuration

All settings are environment variables, read from `.env` at the repository root
([`.env.example`](.env.example) lists them).

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `OPENAI_API_KEY` | yes | | Primary LLM provider |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | yes | | Jobs data |
| `MODEL_SMART` | | `gpt-4.1` | Model for the clarity check, search plan, pay audit and brief |
| `MODEL_FAST` | | `gpt-4.1-mini` | Model for intake parsing, the job-search tool calls and skill extraction |
| `GROQ_API_KEY`, `GROQ_MODEL` | | `openai/gpt-oss-120b` | Fallback provider when both OpenAI models fail |
| `DATABASE_URL` | | in-memory | Postgres connection string for the checkpointer and Store (Neon works) |
| `RUNS_PER_HOUR` | | `5` | Rate limit per client IP on the API, and per chat on Telegram |
| `FRONTEND_ORIGINS` | | `http://localhost:5173` | Comma-separated CORS allow-list |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | | | Enables the [Telegram bot](#telegram-bot) |
| `LANGSMITH_TRACING`, `LANGSMITH_API_KEY` | | `false` | LangSmith tracing |
| `SCOUT_SIMULATE` | | | Failure injection for demos: `429`, `timeout` or `empty` |

The web app reads one variable, `VITE_API_URL` ([`web/.env.example`](web/.env.example)): the API's base URL in
production. Leave it empty in development.

Tunable thresholds (minimum postings, broadening retries, batch size, confidence cut-offs, per-run posting cap) are
constants in [`scout/config.py`](scout/config.py).

## HTTP API

The FastAPI app in [`api/main.py`](api/main.py) wraps the graph. Run endpoints stream
[NDJSON](https://github.com/ndjson/ndjson-spec), one event per line:
`thread` (the run's ID), `node` (a step finished), `interrupt` (a pause, with its payload), `done` (the brief, its
Markdown and the cited postings) or `error`.

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/api/runs` | `{"request": "...", "user_id": "guest", "auto_approve": false}` | Start a run and stream events until a pause or the brief |
| `POST` | `/api/runs/{thread_id}/resume` | `{"value": ...}` | Answer a pause: `{question: answer}` for clarify, `true` or edited fields for the plan |
| `GET` | `/api/runs/{thread_id}` | | Current state: the pending pause or the finished brief |
| `GET` | `/api/health` | | `{"ok", "missing", "persistence"}`; reports any missing API keys |
| `POST` | `/api/warm` | | Wakes the database and OpenAI connection; the web app calls it on page load |
| `GET` | `/api/graph` | | The graph as Mermaid source |
| `POST` | `/api/telegram` | Telegram update | Webhook for the Telegram bot (requires the secret header) |

```bash
curl -N http://localhost:8000/api/runs \
  -H "Content-Type: application/json" \
  -d '{"request": "Data Analyst, Bangalore", "auto_approve": true}'
```

Because run state lives in the checkpointer, a paused run can be resumed after an API restart, from any instance, as
long as `DATABASE_URL` is set.

## Telegram bot

The same graph runs from a Telegram chat through the webhook in [`api/telegram.py`](api/telegram.py). Send
`Engineer, Texas` and clarifying questions come back as inline buttons; tap one or type your own answer. While it
runs, a single progress message updates with each finished step. The reply is a short summary with `brief.md` and
`brief.json` attached. Plan review is skipped in chat.

1. Message [@BotFather](https://t.me/BotFather), send `/newbot`, and copy the token.
2. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (any random string) on the API.
3. Register the webhook once, replacing the three placeholders:

   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=<API_URL>/api/telegram&secret_token=<SECRET>"
   ```

Requests without the matching secret header are rejected with 403. Which question a chat is answering is held in
memory, so an API restart forgets a half-answered question; the run itself survives in the checkpointer.

## Deployment

The live app is three managed services:

| Part | Host | Configuration |
|---|---|---|
| API (FastAPI) | [Render](https://render.com) | [`render.yaml`](render.yaml) blueprint; secrets are entered in the Render dashboard |
| Web app | [Vercel](https://vercel.com) | The Vite project in `web/`, with `VITE_API_URL` set to the API's URL |
| Database | [Neon](https://neon.tech) Postgres | `DATABASE_URL` on the API; tables are created on first start |

Set `FRONTEND_ORIGINS` on the API to the web app's URL, or the browser's requests are blocked by CORS.

> [!NOTE]
> Render's free tier sleeps after 15 minutes without traffic and takes about 30 seconds to wake. An external uptime
> check calling `GET /api/health` every 10 minutes keeps it awake. The health check deliberately does not touch the
> database, so Neon can still pause and stay within its free compute hours; the web app's call to `/api/warm` wakes
> it while the user is typing.

## Testing and evaluation

Tests use a fake LLM and a fake jobs API, so they need no keys and no network:

```bash
pytest -q
```

They cover routing, both pauses and their resumes, plan edits, the broadening loop, salary normalisation, the
implausible-pay flag, deduplication, skill merging and title filtering, confidence and outlook rules, the 300-posting
fan-out, the eval scorers, the HTTP API and the Telegram webhook. [CI](.github/workflows/ci.yml) runs them,
plus the web app's type check and build, on every push to `main` and every pull request.

Evals run the real agent on 30 labelled requests in [`evals/cases.jsonl`](evals/cases.jsonl): 15 that should get a
clarifying question and 15 that should not. They need API keys and spend tokens:

```bash
python -m evals.run               # clarify precision and recall (LLM only)
python -m evals.run --grounding   # also builds 5 full briefs and checks every number traces to the stats
```

Results from 14 Dec 2026 with `gpt-4.1`: 29/30 clarify decisions correct (precision 0.94, recall 1.00). The one miss
asked about "Salesforce Administrator, remote, United States", which is specific enough to search. In the grounding
run, 5/5 briefs had every number traceable to the computed statistics.

## Design decisions

- **Numbers come from code, prose from the model.** Statistics are computed in [`scout/stats.py`](scout/stats.py) and
  [`scout/salary.py`](scout/salary.py), and the brief prompt is given only those values to cite. A wrong sentence is
  possible; a wrong number is not.
- **Confidence is a rule.** High for 30 or more supporting postings, Medium for 10–29, Low below 10
  ([`scout/outlook.py`](scout/outlook.py)). The model never assigns it.
- **The hiring outlook is a visible score.** A 0–5 score from posting volume, employer count, recency and seniority
  mix maps to Favourable (0–1), Competitive (2–3) or Hard to fill (4–5). The model writes only the one-line reason.
- **Pay is normalised, then sanity-checked.** Salaries are annualised in local currency, Adzuna's predicted salaries
  are excluded, and every conversion is counted in the run notes. The model then judges whether the resulting band is
  plausible for the market; it can flag a band but never edit a number.
- **Skills must appear in the posting.** Extracted skills are dropped unless they occur in the posting text, then
  merged through an alias map and counted once per posting. Benefits and the role's own title are filtered out.
- **Cheap model where it's safe.** Parsing, tool calls and skill extraction are high-volume and easy to check, so they
  use the fast model; judgement calls (is the request clear, what to search, is the pay plausible, the brief itself)
  use the stronger one.

Thresholds, the dedupe keys, the broadening ladder and the alternatives considered are in
[WRITEUP.md → Design decisions](WRITEUP.md#design-decisions).

## Edge cases

| Case | Handling |
|---|---|
| Hundreds of postings | Capped at 300 per run, split into batches of 50, analysed in parallel and merged by a reducer |
| Niche role or small location | Broadens twice, then continues with lower confidence; the brief says what was loosened |
| Vague request or vague answer | At most two clarify rounds, then proceeds on assumptions it records |
| Hourly, monthly or missing pay | Annualised, or excluded and counted in the salary audit |
| Implausible pay band | Flagged with a note and shown struck through in the web app |
| Adzuna 429s, timeouts, errors | Three attempts with backoff; errors are returned as data and listed in the run notes |
| Unsupported country | Detected; the brief explains it instead of the run crashing |
| LLM down or malformed output | Retry, then the other OpenAI model, then Groq, then a deterministic brief |

## Known limitations

- **Truncated descriptions.** Adzuna returns about 500 characters per posting, so skill counts understate real demand
  and skill findings usually come out Low or Medium confidence.
- **Demand side only.** There is no candidate-supply data, so the outlook measures demand pressure, not a
  supply/demand ratio.
- **Sparse pay data in some markets.** About 8% of Bangalore postings disclose pay, so bands there rest on few data
  points.
- **Title-based relevance filter.** Postings with unusual title wording can be dropped.
- **Country inference without the LLM** relies on a small built-in city list.

## Project layout

```text
.
├── api/
│   ├── main.py            FastAPI: streaming run/resume endpoints, health, warm-up, rate limit
│   └── telegram.py        Telegram webhook driving the same graph
├── scout/
│   ├── graph.py           StateGraph wiring and conditional edges
│   ├── state.py           Typed graph state and reducers
│   ├── schemas.py         Pydantic models (HiringRequest, SearchPlan, MarketBrief, ...)
│   ├── nodes/             intake + clarify · search (plan, approve, fetch, dedupe, broaden) · analyse · brief
│   ├── tools/adzuna.py    The search_jobs tool: retries, caching, failure injection
│   ├── stats.py           Demand and recency statistics
│   ├── salary.py          Pay annualisation and bands
│   ├── outlook.py         Confidence rules and the hiring-outlook score
│   ├── skills_alias.py    Skill canonicalisation
│   ├── llm.py             Model tiers and the fallback chain
│   ├── persistence.py     Postgres or in-memory checkpointer and Store
│   ├── prompts.py         All prompts
│   └── config.py          Environment settings and thresholds
├── web/src/
│   ├── App.tsx            Page layout
│   ├── hooks/             useRun (run flow and history), useServer (health and warm-up), useReveal
│   ├── components/        RequestForm, ClarifyCard, PlanCard, Trace, BriefView, brief/ sections
│   ├── ui/                Reusable primitives (Button, Panel, Stat, Notice, ...)
│   └── api.ts             NDJSON streaming client
├── cli.py                 Terminal runner; generated samples/
├── app.py                 Earlier single-file Streamlit UI, kept as a fallback
├── evals/                 Labelled requests and live scorers
├── tests/                 Unit, graph, API and Telegram tests
├── samples/               Example briefs for a clear and an ambiguous request
└── docs/                  Architecture diagram and screenshot
```

The design rationale and failure analysis are in [WRITEUP.md](WRITEUP.md).

## License

[MIT](LICENSE)
