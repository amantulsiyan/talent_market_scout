from scout import config
from scout.nodes.search import route_enough
from scout.outlook import confidence, hiring_outlook
from scout.salary import annualise, salary_stats
from scout.skills_alias import canonical, grounded, merge
from scout.stats import company_key, compute_stats, dedupe, employer_groups


def P(i, title="Data Analyst", company="Acme", lo=None, hi=None, pred=False, loc="Bangalore"):
    return {"id": str(i), "title": title, "company": company, "location": loc,
            "created": "2026-12-10T00:00:00Z", "description": "SQL and Postgres, Power BI",
            "salary_min": lo, "salary_max": hi, "salary_predicted": pred, "url": "", "contract_time": None}


def test_annualise_periods():
    assert annualise(25, "USD") == (25 * 2080, "hourly")
    assert annualise(5000, "USD") == (60000, "monthly")
    assert annualise(80000, "USD") == (80000, "annual")
    assert annualise(50000, "INR")[1] == "monthly"


def test_salary_stats_audit_and_threshold():
    ps = [P(i, lo=60000 + i * 1000, hi=70000 + i * 1000) for i in range(6)]
    ps += [P(10, lo=30, hi=30), P(11, lo=90000, hi=90000, pred=True), P(12)]
    s = salary_stats(ps, "USD")
    assert s["audit"]["disclosed"] == 7
    assert s["audit"]["converted_hourly"] == 1
    assert s["audit"]["predicted_excluded"] == 1 and s["audit"]["missing"] == 1
    assert s["median"] is not None
    assert salary_stats(ps[:3], "USD")["median"] is None  # < 5 disclosed


def test_dedupe_by_id_and_content():
    ps = [P(1), P(1), P(2), P(3, company="Other")]
    out, removed = dedupe(ps)
    assert [p["id"] for p in out] == ["1", "3"] and removed == 2


def test_skills_merge_once_per_posting():
    res = [{"skills": {"1": ["Postgres", "PostgreSQL", "SQL"], "2": ["postgresql"]}}]
    m = merge(res)
    assert m["PostgreSQL"]["count"] == 2 and canonical("ms excel") == "Excel"
    assert grounded("PostgreSQL", "we use postgres daily")
    assert not grounded("Kubernetes", "excel reports")


def test_title_like_skills_are_detected():
    from scout.skills_alias import looks_like_title
    assert looks_like_title("Staff Nurse", "Registered Nurse - ICU")
    assert looks_like_title("AZ Delivery Driver", "AZ Driver")
    assert not looks_like_title("Dialysis", "Registered Nurse")
    assert not looks_like_title("Python", "Python Developer")  # single word kept


def test_confidence_rules():
    assert confidence(40) == "High" and confidence(40, mixed=True) == "Medium"
    assert confidence(12) == "Medium" and confidence(3) == "Low"


def test_route_enough():
    plan = {"country_code": "in"}
    few = [P(i) for i in range(5)]
    assert route_enough({"postings": few, "fetch_attempts": 1, "search_plan": plan}) == "broaden"
    assert route_enough({"postings": few, "fetch_attempts": 3, "search_plan": plan}) == "compute_stats"
    many = [P(i) for i in range(config.MIN_POSTINGS)]
    assert route_enough({"postings": many, "fetch_attempts": 1, "search_plan": plan}) == "compute_stats"
    assert route_enough({"postings": few, "fetch_attempts": 1,
                         "search_plan": {"country_code": "xx"}}) == "compute_stats"


def test_outlook_label():
    s = compute_stats([P(i, company=f"C{i}") for i in range(120)], "INR")
    label, score, _ = hiring_outlook(s)
    assert label in ("Competitive", "Hard to fill") and score >= 2


def test_employer_names_merge():
    assert company_key("Ryder System, Inc.") == "ryder system"
    g = employer_groups(["Ryder System", "Ryder System", "Ryder", "RYDER SYSTEM INC", "Penske Truck Rental",
                         "Penske Truck Leasing", "AB", "AB InBev", "Unknown"])
    assert {g["Ryder"], g["RYDER SYSTEM INC"], g["Ryder System"]} == {"Ryder System"}
    assert g["Penske Truck Rental"] != g["Penske Truck Leasing"]  # different businesses stay apart
    assert g["AB"] != g["AB InBev"]  # short names never act as a prefix


def test_top_employers_use_merged_names():
    ps = [P(i, title=f"Analyst {i}", company=c) for i, c in enumerate(["Ryder"] * 3 + ["Ryder System"] * 2 + ["Acme"])]
    s = compute_stats(ps, "INR")
    assert s["unique_employers"] == 2
    assert s["top_employers"][0]["company"] == "Ryder" and s["top_employers"][0]["postings"] == 5


def test_markdown_links_evidence_postings():
    from scout.nodes.brief import to_markdown
    ins = lambda ids: {"text": "T", "confidence": "High", "posting_count": len(ids), "basis": "demand",
                       "evidence_ids": ids}
    brief = {"role": "R", "location": "L", "summary": "S", "insights": [ins(list("abcde")), ins(["a"])],
             "hiring_outlook": {"label": "Competitive", "reason": "r"},
             "recommendations": {"job_title": "J", "top_skills": [], "salary_band": {
                 "median": None, "note": "", "p25": None, "p75": None, "currency": "USD", "disclosed_count": 0}},
             "run_notes": {"questions_and_answers": [], "postings_fetched": 5, "postings_analysed": 5,
                           "search_plan": {}, "salary_audit": {}, "skills_dropped_ungrounded": 0,
                           "broaden_steps": [], "assumptions": [], "api_errors": []}}
    posts = {k: {"title": f"Dev [{k}]", "company": "Acme", "url": f"https://x/{k}"} for k in "abcd"}
    md = to_markdown(brief, posts)
    assert "  - [Dev \\[a\\], Acme](https://x/a)" in md   # brackets escaped
    assert md.count("](https://x/") == 4                  # 3 capped + 1 for the second insight
    assert "and 1 more posting\n" in md                    # "e" has no posting, so not counted
    assert "](" not in to_markdown(brief)                  # no postings, no links


def test_cited_sources_only_cited_postings():
    from scout.nodes.brief import cited_sources
    brief = {"insights": [{"evidence_ids": ["1", "2"]}, {"evidence_ids": ["2", "missing"]}]}
    out = cited_sources(brief, [P(1), P(2), P(3)])
    assert set(out) == {"1", "2"}                                     # uncited "3" left out, unknown id ignored
    assert set(out["1"]) == {"title", "company", "location", "url"}


def test_related_blocks_unrelated_skill_merges():
    from scout.skills_alias import related
    assert related("Data Bricks", "Databricks")
    assert related("PySpark", "Spark")
    assert related("GCP", "Google Cloud Platform")
    assert related("Gen AI", "AI")
    assert not related("Reporting", "Tableau")
    assert not related("Cloud Data Quality (CDQ)", "Azure")
    assert not related("Big Data Technologies", "Google BigQuery")


def test_role_names_are_not_skills():
    from scout.skills_alias import is_role_name
    assert is_role_name("Advanced Nurse Practitioner")
    assert is_role_name("Data Engineer")
    assert not is_role_name("Stakeholder management")
    assert not is_role_name("SQL")


def test_plan_edit_is_described():
    from scout.nodes.search import describe_edit
    old = {"title_variants": ["data analyst"], "location": "Bangalore", "max_days_old": 30}
    assert describe_edit(old, {**old, "max_days_old": 11}) == "last 11 days instead of 30"
    assert describe_edit(old, dict(old)) == "no changes"


def test_related_needs_all_words_of_the_shorter_name():
    from scout.skills_alias import related
    assert not related("IV sedation", "IV Therapy")
    assert related("Excel", "Advanced Excel")


def test_role_acronyms_are_not_skills():
    from scout.skills_alias import is_role_acronym
    text = "Advanced Nurse Practitioner needed. ANP experience with IV therapy."
    assert is_role_acronym("ANP", text)
    assert not is_role_acronym("SQL", text)
    assert not is_role_acronym("IV", text)
