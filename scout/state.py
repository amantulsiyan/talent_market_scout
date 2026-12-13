"""Typed graph state. Every field is documented in the README state table."""
import operator
from typing import Annotated, Optional, TypedDict


class ScoutState(TypedDict, total=False):
    # Input
    raw_request: str                # free text from the user
    user_id: str                    # key for long-term Store memory
    auto_approve: bool              # skip the plan-approval pause
    # Intake + clarification
    request: dict                   # HiringRequest
    clarity: dict                   # latest ClarityCheck
    clarification_qa: Annotated[list[dict], operator.add]
    clarify_rounds: int
    assumptions: Annotated[list[str], operator.add]
    # Search
    search_plan: dict               # SearchPlan (possibly user-edited)
    fetch_attempts: int             # 1 = first fetch, 2-3 = broadened retries
    raw_postings: Annotated[list[dict], operator.add]   # every posting fetched, all attempts
    postings: list[dict]            # deduped + relevant
    broaden_log: Annotated[list[str], operator.add]
    api_errors: Annotated[list[str], operator.add]
    # Analysis
    stats: dict                     # deterministic numbers (stats.py)
    batch_results: Annotated[list[dict], operator.add]  # Send fan-out outputs
    skills: dict                    # merged skill -> {count, evidence_ids}
    llm_notes: Annotated[list[str], operator.add]
    # Output
    brief: dict                     # MarketBrief
    brief_markdown: str


class BatchState(TypedDict):
    """Payload for one Send() analysis worker."""
    batch_id: int
    batch: list[dict]
