"""Pydantic models: every LLM output and the final brief go through these."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


# ---------- LLM outputs ----------
class HiringRequest(BaseModel):
    role: str = Field(description="Job role as the user stated it, e.g. 'Data Analyst'")
    location: str = Field(description="City/region/country as stated, e.g. 'Bangalore'")
    country_code: Optional[str] = Field(
        None, description="ISO-3166 alpha-2 lowercase country code the location is in, e.g. 'in', 'us', 'gb'")
    seniority: Optional[str] = Field(None, description="junior / mid / senior / lead, if stated")
    work_mode: Optional[Literal["remote", "onsite", "hybrid"]] = None
    currency: Optional[str] = Field(None, description="ISO currency code if the user stated one")


class ClarifyQuestion(BaseModel):
    question: str
    options: list[str] = Field(default_factory=list, description="2-5 short suggested answers")


class ClarityCheck(BaseModel):
    is_clear: bool = Field(description="True if role and location are specific enough to search")
    reasoning: str = Field(description="One sentence: why clear or not")
    questions: list[ClarifyQuestion] = Field(
        default_factory=list, description="1-3 targeted questions, only if not clear")
    refined_role: str = Field(description="Best specific role title given everything known so far")
    refined_location: str = Field(description="Best specific search location given everything known so far")
    assumptions: list[str] = Field(default_factory=list,
                                   description="Assumptions made to resolve remaining ambiguity")


class SearchPlan(BaseModel):
    title_variants: list[str] = Field(description="2-4 job-title search strings, most specific first")
    location: str = Field(description="Location string for the jobs API 'where' parameter; '' = whole country")
    country_code: str
    max_days_old: int = 30
    target_postings: int = 150
    seniority: Optional[str] = None
    rationale: str = ""


class PostingSkills(BaseModel):
    posting_id: str
    skills: list[str] = Field(description="Concrete skills/tools/certifications explicitly in the text")


class BatchSkills(BaseModel):
    items: list[PostingSkills]


class SkillGroup(BaseModel):
    canonical: str = Field(description="Preferred common name, e.g. 'PostgreSQL'")
    variants: list[str] = Field(description="Names from the input list that mean the same skill")


class SkillClusters(BaseModel):
    groups: list[SkillGroup] = Field(description="Only groups with 2+ variants")


class PayCheck(BaseModel):
    plausible: bool = Field(description="True if the annual band is believable for this role and place")
    reason: str = Field(description="One sentence; if implausible, what looks wrong (e.g. too low, mixed units)")


class InsightDraft(BaseModel):
    text: str = Field(description="One specific finding that cites numbers from the stats")
    basis: Literal["demand", "recency", "employers", "compensation", "skills"]


class BriefDraft(BaseModel):
    summary: str = Field(description="2-3 sentences on the market for this role and location")
    insights: list[InsightDraft] = Field(description="4-7 findings")
    suggested_title: str
    outlook_reason: str = Field(description="One line justifying the given hiring outlook label")


# ---------- Final brief ----------
Confidence = Literal["High", "Medium", "Low"]
Outlook = Literal["Favourable", "Competitive", "Hard to fill"]


class Insight(BaseModel):
    text: str
    basis: str
    confidence: Confidence
    posting_count: int
    evidence_ids: list[str] = Field(default_factory=list)


class SalaryBand(BaseModel):
    currency: str
    period: Literal["annual"] = "annual"
    p25: Optional[float] = None
    median: Optional[float] = None
    p75: Optional[float] = None
    disclosed_count: int = 0
    note: str = ""


class Recommendations(BaseModel):
    job_title: str
    salary_band: SalaryBand
    top_skills: list[str]


class HiringOutlook(BaseModel):
    label: Outlook
    reason: str
    score: int
    signals: dict


class RunNotes(BaseModel):
    questions_and_answers: list[dict] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    search_plan: dict = Field(default_factory=dict)
    broaden_steps: list[str] = Field(default_factory=list)
    postings_fetched: int = 0
    postings_analysed: int = 0
    salary_audit: dict = Field(default_factory=dict)
    skills_dropped_ungrounded: int = 0
    api_errors: list[str] = Field(default_factory=list)
    llm_notes: list[str] = Field(default_factory=list)


class MarketBrief(BaseModel):
    role: str
    location: str
    summary: str
    insights: list[Insight]
    recommendations: Recommendations
    hiring_outlook: HiringOutlook
    run_notes: RunNotes
