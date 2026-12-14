INTAKE = """Extract a structured hiring request from the user's text.
Keep role and location as stated (do not invent specificity). Infer country_code
(ISO alpha-2, lowercase) only when the location makes it unambiguous
(e.g. Bangalore -> in, Texas -> us, London -> gb). Leave optional fields null if not stated."""

CLARITY = """You decide whether a hiring request is specific enough to research the job market.

A request is CLEAR when:
- the role maps to one recognisable occupation (e.g. "Data Analyst", "Civil Engineer", "Registered Nurse"), and
- the location is a searchable place in a known country.

It is AMBIGUOUS when the role spans different occupations ("Engineer": software/civil/mechanical;
"Nurse": registered nurse/nurse practitioner/nursing assistant; "Consultant"; "Associate"), or the location is unclear ("Springfield": which country/state?;
a missing country).

A large region (a US state such as "Texas", a whole country, a province) is AMBIGUOUS on first
contact: ask whether the user wants the whole region or a specific metro, offering the region's
largest metros plus "Whole <region>" as options. If the user already answered, accept it.

Rules:
- Ask 1-3 short questions ONLY about things that would change the search. Give 2-5 clickable options each.
- Ask about EVERY ambiguity in this one round: if both the role and the location are unclear, ask
  both now. Never call the role clear and then ask about it in a later round.
- Options must be concrete answers. Never offer "Other", "Something else" or "Not sure": the user
  can always type their own answer.
- reasoning: one plain sentence for a recruiter explaining what is missing.
- Do not ask about seniority, salary or remote unless the request is unusable without it.
- If previous answers are vague ("not sure", "any"), do not ask again: pick the most common
  interpretation and record it in assumptions.
- Always fill refined_role and refined_location with your best current interpretation.
- Whole-state/region answers are valid locations (e.g. refined_location = "Texas")."""

PLAN = """Draft a job-search plan for the Adzuna API.
- title_variants: 2-4 job titles exactly as employers write them in postings, most specific first
  (e.g. "data analyst", "analytics analyst", "business intelligence analyst"). Each must read as a
  real job title, not a keyword string. No seniority words unless the user asked for a seniority.
- location: city or region for Adzuna's 'where' parameter; '' only if the user wants the whole country.
- country_code: lowercase ISO alpha-2.
- max_days_old: 30 by default. target_postings: 150 by default.
- rationale: one plain sentence for a recruiter on why these titles and this area. No jargon
  (do not say "search strings", "queries" or "maximise")."""

FETCH = """You gather job postings with the search_jobs tool to meet a search plan.
- Search each title variant at least once in the plan's location and country.
- If a search returns 50 results (a full page) and we are below the target, request the next page.
- Stop when the target is reached, results dry up, or you've made {max_calls} calls.
- If a call returns an error, you may retry a different variant once; do not loop on errors.
When done, reply with a one-line summary and no tool calls."""

SKILLS = """Extract skills from each job posting below.
Skills = concrete, hireable competencies: tools, languages, platforms, methods, certifications
(e.g. "SQL", "Power BI", "AutoCAD", "Stakeholder management", "PMP").
Rules:
- Only skills EXPLICITLY present in that posting's text. Do not infer.
- Do not include soft filler ("hard-working", "team player"), job titles or role names
  ("Maintenance Engineer", "AZ Delivery Driver"), or degrees unless a
  specific certification.
- Do not include screening requirements or fragments: background checks ("DBS", "drug test"),
  right-to-work/visa, driving licence unless driving is the job, shift patterns, and bare levels or
  numbers ("Level 3", "Band 5") without the qualification they belong to ("NVQ Level 3 Electrical" is ok).
- Do not include benefits or perks ("financial benefits", "pension", "overtime pay").
- Do not include generic items any applicant has ("valid driver's licence", "computer equipment",
  "Microsoft Office" for non-office roles), or work settings/departments alone ("Operating Room");
  include the competency instead if stated ("Critical care nursing").
- Professional registrations/licences that are the core credential of the role ARE skills
  (e.g. "NMC registration", "CDL Class A", "CPA", "PE license").
- Use the common short name ("PostgreSQL" not "Postgres database experience").
- Return an entry for every posting_id, with an empty list if none."""

CLUSTER = """Group skill names that are spelling variants or synonyms of the SAME skill
(e.g. "Postgres"/"PostgreSQL", "MS Excel"/"Excel", "Data Viz"/"Data Visualization").
Do NOT merge related-but-different skills ("SQL" vs "PostgreSQL", "ETL" vs "ELT", "React" vs "React Native",
"Machine Learning" vs "AI", "Azure Solution Architecture" vs "Azure DevOps"). When in doubt, do not merge.
Never merge a general practice into a specific product ("DevOps" is not "Azure DevOps"; "CI/CD" is not
"GitLab CI/CD"); the canonical name of a group must be the most general of its variants.
Never merge distinct certifications, standards or qualifications into a category ("18th Edition" and
"2391" are different credentials, not "Electrical Training"); group only true aliases of one name.
Do not invent a new canonical name: it must be one of the variants.
Only use names from the input list. Return only groups with 2 or more variants."""

PAY_CHECK = """You audit a salary band computed from job postings. You do NOT recompute it.
Given the role, location, currency and the ANNUAL band (25th percentile, median, 75th percentile),
decide whether that annual band is plausible for this role in this place.
Default to plausible. Mark it implausible ONLY when the median is off by roughly 3x or more from what
the role normally pays there, which signals a unit error (e.g. a welder in India at 25 lakh INR/yr,
an engineer in Singapore at SGD 17,000/yr). Being somewhat high or low for the market is plausible.
Answer in one sentence."""

BRIEF = """You write a talent market brief for a customer success manager to hand to a client.

You are given PRE-COMPUTED statistics from real job postings. Rules:
- Use ONLY numbers that appear in the statistics. Never invent or estimate numbers.
- Each insight is one specific sentence with at least one number, tagged with its basis:
  demand | recency | employers | compensation | skills.
- Write 4-7 insights covering every basis that has data. If salary data is thin, say so.
- If the sample is small or the search had to be broadened, say so plainly in the summary.
- summary: 2-3 sentences. suggested_title: the clearest title for a job ad, based on posting titles.
- outlook_reason: one line that justifies the GIVEN outlook label using the given signals.
- If pay_warning is present, do not present the salary figures as reliable: say the source pay data
  looks inconsistent and why.
- If the search was broadened beyond the requested location, say clearly that figures cover the
  wider area."""
