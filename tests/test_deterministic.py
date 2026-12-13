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
