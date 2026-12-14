# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Recruiters preparing for a hiring kickoff. A recruiter runs a role and city ("Data Analyst, Bangalore"), checks the agent's search, and then forwards or presents the finished brief to a hiring manager. The brief has to persuade a second reader who did not watch the run.

## Product Purpose

Talent Market Scout turns live job postings into an evidence-backed hiring-market brief: how many roles are open, what they pay, which skills to lead with, and how hard the role will be to fill. Success is a hiring manager accepting the brief's numbers because every claim can be traced to real postings.

## Positioning

Every number is computed by tested code from real Adzuna postings, and every finding links to the postings behind it. The language model writes prose only. The agent pauses for a human when a request is vague and before it spends API calls on a search.

## Operating Context

- Used before or during a kickoff meeting with a hiring manager, often on a laptop, sometimes checked on a phone.
- Briefs leave the app as JSON or Markdown downloads, with source links included.
- A run takes roughly 20–60 seconds and streams its progress step by step.
- Two human pauses: clarifying questions for vague requests, and approval of the search plan (titles, location, days).

## Capabilities and Constraints

- React 19 + Vite + Tailwind v4 frontend (`web/`), FastAPI streaming API (`api/`), LangGraph agent (`scout/`).
- Data source is Adzuna only: demand-side data, no candidate supply. The hiring outlook is a demand-pressure proxy, scored 0–5 where higher means harder to fill.
- Salary bands come only from postings that disclose pay; bands with too few points, or that look inconsistent, are flagged rather than shown as fact.
- Small searches broaden automatically (dates, then whole country), and the brief says so.
- Per-IP rate limit on the live API.

## Brand Commitments

Name: Talent Market Scout. No visual identity is binding; the look is open for replacement.

## Evidence on Hand

- Live app: https://talent-market-scout-snowy.vercel.app
- Sample briefs with source links: `samples/clear_data_analyst_bangalore/`, `samples/ambiguous_engineer_texas/`.
- No customer testimonials, logos or usage metrics exist; do not invent them.

## Product Principles

1. Evidence before prose: a claim without its postings is not finished.
2. Say what the data cannot show (low salary disclosure, broadened search, no supply data) instead of hiding it.
3. The human stays in charge of the search; the agent asks rather than guesses.
4. The brief is written for the hiring manager who reads it second.

## Accessibility & Inclusion

Target WCAG 2.2 AA: keyboard operable, visible focus, reduced motion respected, readable on mobile.
