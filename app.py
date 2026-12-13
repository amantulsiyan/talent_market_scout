"""Streamlit UI: request -> clarify pause -> plan approval -> live trace -> brief."""
import json
import time
import uuid

import streamlit as st
from langgraph.types import Command

from scout import config
from scout.graph import build_graph

RUNS_PER_HOUR = 5

st.set_page_config(page_title="Talent Market Scout", page_icon="🔎", layout="wide")


@st.cache_resource
def graph():
    return build_graph()


ss = st.session_state
ss.setdefault("thread_id", None)
ss.setdefault("pending", None)
ss.setdefault("result", None)
ss.setdefault("trace", [])
ss.setdefault("run_times", [])


def run(inp):
    cfg = {"configurable": {"thread_id": ss.thread_id}}
    box = st.status("Agent running…", expanded=True)
    for chunk in graph().stream(inp, cfg, stream_mode="updates"):
        for node, upd in chunk.items():
            if node == "__interrupt__":
                continue
            line = node
            if isinstance(upd, dict):
                if node == "fetch_postings":
                    line += f" — fetched {len(upd.get('raw_postings', []))} postings"
                elif node == "dedupe_filter":
                    line += f" — {len(upd.get('postings', []))} relevant after dedupe"
                elif node == "broaden":
                    line += f" — {upd.get('broaden_log', [''])[0]}"
            ss.trace.append(line)
            box.write("✅ " + line)
    state = graph().get_state(cfg)
    if state.interrupts:
        ss.pending = state.interrupts[0].value
        box.update(label="Waiting for your input", state="running")
    else:
        ss.pending, ss.result = None, state.values
        box.update(label="Done", state="complete")
    st.rerun()


with st.sidebar:
    st.header("Talent Market Scout")
    user = st.text_input("Your name (remembers preferences)", value="guest")
    auto = st.checkbox("Auto-approve search plan", value=False)
    if ss.trace:
        st.subheader("Trace")
        for t in ss.trace:
            st.caption(t)
    with st.expander("Graph"):
        st.code(graph().get_graph().draw_mermaid(), language="mermaid")

st.title("🔎 Talent Market Scout")
missing = [k for k in ("OPENAI_API_KEY", "ADZUNA_APP_ID", "ADZUNA_APP_KEY") if not getattr(config, k)]
if missing:
    st.error(f"Missing configuration: {', '.join(missing)}")

with st.form("req"):
    text = st.text_input("Hiring request", placeholder="e.g. Data Analyst, Bangalore")
    go = st.form_submit_button("Scout the market")
if go and text.strip():
    ss.run_times = [t for t in ss.run_times if time.time() - t < 3600]
    if len(ss.run_times) >= RUNS_PER_HOUR:
        st.warning("Run limit reached (5 per hour). Please try later.")
    else:
        ss.run_times.append(time.time())
        ss.thread_id, ss.pending, ss.result, ss.trace = str(uuid.uuid4()), None, None, []
        run({"raw_request": text.strip(), "user_id": user.strip().lower(), "auto_approve": auto})

p = ss.pending
if p and p["type"] == "clarify":
    st.info(f"**I need a bit more detail.** {p.get('reason', '')}")
    with st.form("clarify"):
        answers = {}
        for i, q in enumerate(p["questions"]):
            opts = (q.get("options") or []) + ["Other (type below)"]
            choice = st.radio(q["question"], opts, key=f"q{i}")
            other = st.text_input("Other", key=f"o{i}", label_visibility="collapsed",
                                  placeholder="Type your own answer")
            answers[q["question"]] = other if choice.startswith("Other") else choice
        if st.form_submit_button("Continue"):
            run(Command(resume=answers))
elif p and p["type"] == "approve_plan":
    st.info("**Review the search plan before I fetch postings.**")
    plan = p["plan"]
    with st.form("plan"):
        variants = st.text_input("Title variants (comma-separated)", ", ".join(plan["title_variants"]))
        loc = st.text_input("Location (blank = whole country)", plan["location"])
        days = st.slider("Max days old", 7, 90, plan["max_days_old"])
        if st.form_submit_button("Approve & fetch"):
            edit = {"title_variants": [v.strip() for v in variants.split(",") if v.strip()],
                    "location": loc.strip(), "max_days_old": days}
            changed = {k: v for k, v in edit.items() if v != plan.get(k)}
            run(Command(resume=changed or True))

r = ss.result
if r and r.get("brief"):
    b = r["brief"]
    o = b["hiring_outlook"]
    color = {"Favourable": "green", "Competitive": "orange", "Hard to fill": "red"}[o["label"]]
    st.subheader(f"{b['role']} — {b['location']}")
    st.markdown(f":{color}[**{o['label']}**] — {o['reason']}")
    st.write(b["summary"])
    rec = b["recommendations"]
    band = rec["salary_band"]
    c1, c2, c3 = st.columns(3)
    c1.metric("Postings analysed", b["run_notes"]["postings_analysed"])
    c2.metric(f"Median pay ({band['currency']}/yr)", f"{band['median']:,.0f}" if band["median"] else "n/a")
    c3.metric("Suggested title", rec["job_title"])
    st.markdown("**Lead skills:** " + (", ".join(rec["top_skills"]) or "n/a"))
    urls = {p["id"]: p for p in r.get("postings", [])}
    st.subheader("Insights")
    for i in b["insights"]:
        with st.expander(f"[{i['confidence']}] {i['text']}  (n={i['posting_count']})"):
            for pid in i["evidence_ids"][:15]:
                if pid in urls:
                    q = urls[pid]
                    st.markdown(f"- [{q['title']} — {q['company']}]({q['url']})")
    with st.expander("Run notes"):
        st.json(b["run_notes"])
    c1, c2 = st.columns(2)
    c1.download_button("Download JSON", json.dumps(b, indent=2), "brief.json")
    c2.download_button("Download Markdown", r["brief_markdown"], "brief.md")
