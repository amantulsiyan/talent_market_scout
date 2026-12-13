# Talent Market Scout: write-up

**Live app:** https://talent-market-scout-snowy.vercel.app · **Code:** see README

## Architecture
The agent is a single LangGraph `StateGraph` of 13 nodes over a typed `ScoutState`. A FastAPI server
streams each step to a React UI, and Postgres (Neon) holds the checkpointer and the long-term Store.

`intake → assess_clarity ⇢ clarify⏸ / plan_search → approve_plan⏸ → fetch_postings → dedupe_filter ⇢ broaden / compute_stats ⇢ analyse_batch×N → merge_skills → write_brief → render`

- **Routing lives in edges, not nodes.** Three conditional edges carry the decisions: *clear?* (`route_clarity`),
  *enough postings?* (`route_enough`: at least 30, or 2 retries used, or an unsupported country) and the
  `Send` fan-out of 50-posting batches for skill extraction. Nodes only read and write state, so every
  routing decision can be found in `graph.py`.
- **State is shaped for auditability.** Lists that grow across retries or parallel workers (`raw_postings`,
  `batch_results`, `broaden_log`, `api_errors`, `assumptions`) use `add` reducers, so nothing is
  overwritten and the run notes can report exactly what happened.
- **The LLM writes words; code computes numbers.** This was the central decision. Counts, recency,
  employer concentration, salary median/IQR (annualised, with predicted salaries excluded) and skill
  counts come from plain Python. The model extracts skills and writes prose, but it only sees
  precomputed stats and is told to cite them. Confidence tags (High at n≥30, Medium at 10–29, Low
  below 10, minus one level when pay is widely spread) and the hiring-outlook score are rules in code.
  Every insight carries the posting IDs behind it, which the UI turns into links.
- **Tool calling with a guard rail.** The fetch node binds the Adzuna `@tool` and lets the model pick
  title variants and pages, capped at 8 calls. The tool never raises: rate limits and timeouts are
  retried with backoff and then returned as data, so the brief can report them.
- **Model tiers and fallbacks.** A strong model handles clarify, plan and brief; a mini model handles
  intake and batch extraction. Every structured call goes through primary → retry with the validation
  error → the other tier → Groq → a deterministic fallback. A run cannot crash because the LLM failed.

## Human in the loop
There are two pauses, both `interrupt()` calls with no side effects before them, because a resumed
node re-executes from the top:
1. **Clarify**, only when the request is ambiguous. "Engineer, Texas" produces two questions (which
   discipline, and whole state or which metro) with clickable options. The answers go into state and the
   graph returns to `assess_clarity`, so a vague answer can trigger one more round. After 2 rounds the
   agent proceeds on stated assumptions instead of nagging.
2. **Plan approval**, which can be skipped. The user sees the title variants, location and date range and can
   edit them before any API quota is spent.

Resuming is `Command(resume=value)` on the same `thread_id`. Because state lives in a Postgres
checkpointer, I verified that a run paused in one process resumes correctly in a different process.
That is what happens when the free-tier server sleeps between a question and its answer.

## Failure modes (honest)
- **Skill counts undercount reality.** Adzuna returns only about 500 characters of each description,
  so SQL appears in about 8 of 107 Bangalore analyst postings. The grounding check stops hallucinated
  skills but cannot recover truncated text, so skill insights are usually tagged Low or Medium.
- **The outlook is a demand-side proxy.** There is no candidate-supply data, so "Hard to fill" really
  means "high demand pressure". Thresholds were set by judgement, not calibrated against time-to-hire.
- **Salary disclosure varies widely:** 68% of postings for London nurses, about 8% for Bangalore
  analysts. In India the band often rests on fewer than 10 postings. Pay is not converted between
  currencies.
- **Source pay units are sometimes wrong, and I can only flag them, not fix them.** Rehearsing 12 random
  role/location pairs showed Adzuna reporting Singapore DevOps pay as ~SGD 1–2.5k (weekly-looking) and
  mixing monthly, annual and extra-zero figures for Indian welders. My period rule turned those into SGD
  17k/yr and ₹25.8 lakh/yr. I added a pay audit: the model judges whether the code-computed band is
  plausible (it never edits numbers), and an implausible band is kept but marked unreliable, with pay
  findings forced to Low. On 8 labelled bands it got 8/8, but it is still a judgement call.
- **Skill extraction needed several guard rails.** Rehearsals surfaced job titles, hospital departments,
  benefits and licences listed as skills, and an over-eager merge step ("Machine Learning"→"AI",
  "18th Edition"→"Electrical Training"). Prompt rules fixed most of it; job titles needed a code filter,
  because the model did not follow that instruction reliably.
- **Broadening can drift.** Falling back to a bare head noun ("developer") pulled Java/SAP jobs into a
  Python search, so generic head nouns are no longer added. Broadening to the whole country is labelled
  "(searched nationwide)" so local figures are not overstated.
- **The relevance filter is keyword-based** on titles. Unusual titles can be dropped, and one
  employer's templated ads were only caught after I added a description-based dedupe key.
- **Country coverage** is limited to Adzuna's 19 countries; elsewhere (e.g. Dubai) the agent explains
  instead of answering. Real Adzuna 503s during rehearsal were retried, then reported, without a crash.

## What's next
- Fetch full job descriptions (where the publisher's terms allow), or add a second source, to fix skill counts.
- Calibrate the outlook against real time-to-fill data, which Joveo has and I don't.
- Compare markets side by side ("Pune vs Bangalore") as a second graph entry point that reuses the nodes.
- Add an eval set of 30 labelled requests that scores clarify precision and brief grounding in CI.
- A candidate-facing extension: parse a resume, then rank matching postings from a crawled database of
  company career pages with embeddings and a reranker, refreshed every 6 hours.
