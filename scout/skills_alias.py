"""Skill canonicalisation: merge spelling variants and count once per posting."""
import re
from collections import defaultdict

ALIASES = {
    "postgres": "PostgreSQL", "postgresql": "PostgreSQL", "psql": "PostgreSQL",
    "js": "JavaScript", "javascript": "JavaScript", "ts": "TypeScript", "typescript": "TypeScript",
    "node": "Node.js", "nodejs": "Node.js", "node.js": "Node.js",
    "react": "React", "reactjs": "React", "react.js": "React",
    "ms excel": "Excel", "microsoft excel": "Excel", "excel": "Excel", "advanced excel": "Excel",
    "powerbi": "Power BI", "power bi": "Power BI", "ms power bi": "Power BI",
    "tableau": "Tableau", "sql": "SQL", "mysql": "MySQL", "ms sql": "SQL Server",
    "mssql": "SQL Server", "sql server": "SQL Server", "python": "Python", "python3": "Python",
    "aws": "AWS", "amazon web services": "AWS", "gcp": "GCP", "google cloud": "GCP",
    "azure": "Azure", "microsoft azure": "Azure", "k8s": "Kubernetes", "kubernetes": "Kubernetes",
    "docker": "Docker", "ml": "Machine Learning", "machine learning": "Machine Learning",
    "ai": "AI", "nlp": "NLP", "autocad": "AutoCAD", "solidworks": "SolidWorks",
    "ci/cd": "CI/CD", "cicd": "CI/CD", "git": "Git", "github": "Git",
    "golang": "Go", "c sharp": "C#", "c#": "C#", "dotnet": ".NET", ".net": ".NET",
}


def _key(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip().lower().strip(".,;:()"))


def canonical(skill: str) -> str:
    k = _key(skill)
    if k in ALIASES:
        return ALIASES[k]
    return skill.strip() if any(c.isupper() for c in skill[1:]) else skill.strip().title()


def grounded(skill: str, text: str) -> bool:
    """Skill (or an alias of it) must literally appear in the posting text."""
    t = text.lower()
    k = _key(skill)
    if k and k in t:
        return True
    canon = canonical(skill)
    return any(alias in t for alias, c in ALIASES.items() if c == canon and len(alias) > 2)


def looks_like_title(skill: str, posting_title: str) -> bool:
    """A multi-word 'skill' that is really a job title: it ends with a role noun from the posting's
    title ("Staff Nurse" in a "Registered Nurse - ICU" ad, "AZ Delivery Driver" in an "AZ Driver" ad)."""
    s = re.findall(r"[a-z]+", skill.lower())
    t = set(re.findall(r"[a-z]+", posting_title.lower()))
    return len(s) >= 2 and s[-1] in t


def merge(batch_results: list[dict], extra_aliases: dict[str, str] | None = None) -> dict:
    """batch_results: [{posting_id: [skills]}] -> {canonical: {count, evidence_ids}}.
    A posting counts once per skill, even if it lists several variants of it."""
    extra = extra_aliases or {}
    per_skill: dict[str, set[str]] = defaultdict(set)
    for res in batch_results:
        for pid, skills in res.get("skills", {}).items():
            names = {canonical(x) for x in skills if x.strip()}
            for s in {extra.get(n, n) for n in names}:
                per_skill[s].add(pid)
    ranked = sorted(per_skill.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    return {s: {"count": len(ids), "evidence_ids": sorted(ids)[:30]} for s, ids in ranked}
