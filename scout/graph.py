"""The LangGraph StateGraph: nodes, edges and the two routing decisions."""
from langgraph.graph import END, START, StateGraph

from scout.nodes.analyse import analyse_batch, fan_out, merge_skills, stats_node
from scout.nodes.brief import render, write_brief
from scout.nodes.intake import assess_clarity, clarify, intake, route_clarity
from scout.nodes.search import (approve_plan, broaden, dedupe_filter, fetch_postings, plan_search,
                                route_enough)
from scout.persistence import get_persistence
from scout.state import ScoutState


def build_graph():
    g = StateGraph(ScoutState)
    g.add_node("intake", intake)
    g.add_node("assess_clarity", assess_clarity)
    g.add_node("clarify", clarify)
    g.add_node("plan_search", plan_search)
    g.add_node("approve_plan", approve_plan)
    g.add_node("fetch_postings", fetch_postings)
    g.add_node("dedupe_filter", dedupe_filter)
    g.add_node("broaden", broaden)
    g.add_node("compute_stats", stats_node)
    g.add_node("analyse_batch", analyse_batch)
    g.add_node("merge_skills", merge_skills)
    g.add_node("write_brief", write_brief)
    g.add_node("render", render)

    g.add_edge(START, "intake")
    g.add_edge("intake", "assess_clarity")
    # Decision 1: request clear?
    g.add_conditional_edges("assess_clarity", route_clarity, ["clarify", "plan_search"])
    g.add_edge("clarify", "assess_clarity")
    g.add_edge("plan_search", "approve_plan")
    g.add_edge("approve_plan", "fetch_postings")
    g.add_edge("fetch_postings", "dedupe_filter")
    # Decision 2: enough postings?
    g.add_conditional_edges("dedupe_filter", route_enough, ["broaden", "compute_stats"])
    g.add_edge("broaden", "fetch_postings")
    # Parallel batched analysis
    g.add_conditional_edges("compute_stats", fan_out, ["analyse_batch", "merge_skills"])
    g.add_edge("analyse_batch", "merge_skills")
    g.add_edge("merge_skills", "write_brief")
    g.add_edge("write_brief", "render")
    g.add_edge("render", END)

    checkpointer, store = get_persistence()
    return g.compile(checkpointer=checkpointer, store=store)
