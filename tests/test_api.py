import time
"""API tests: NDJSON streaming, pause, resume and rate limit (fake LLM/API)."""
import json

import pytest
from fastapi.testclient import TestClient

import api.main as api_main
from tests.test_graph import patched  # noqa: F401  (fixture)


def events(resp):
    return [json.loads(line) for line in resp.iter_lines() if line]


@pytest.fixture
def client(patched):  # noqa: F811
    patched(60)
    api_main.graph.cache_clear()
    api_main._hits.clear()
    return TestClient(api_main.app)


def test_start_pause_resume_done(client):
    with client.stream("POST", "/api/runs", json={"request": "Engineer, Texas", "auto_approve": True}) as r:
        ev = events(r)
    thread = ev[0]["thread_id"]
    assert ev[-1]["type"] == "interrupt" and ev[-1]["payload"]["type"] == "clarify"
    assert any(e.get("node") == "assess_clarity" for e in ev)

    with client.stream("POST", f"/api/runs/{thread}/resume", json={"value": {"Which engineer?": "Software"}}) as r:
        ev = events(r)
    done = ev[-1]
    assert done["type"] == "done"
    assert done["brief"]["run_notes"]["questions_and_answers"][0]["answer"] == "Software"
    assert done["postings"]  # evidence postings included for links
    assert client.get(f"/api/runs/{thread}").json()["type"] == "done"


def test_resume_when_not_paused_is_409(client):
    with client.stream("POST", "/api/runs", json={"request": "Data Analyst, Austin", "auto_approve": True}) as r:
        thread = events(r)[0]["thread_id"]
    assert client.post(f"/api/runs/{thread}/resume", json={"value": True}).status_code == 409


def test_origins_parsing():
    assert api_main._origins(" https://a.vercel.app/ ,http://localhost:5173  # note") == [
        "https://a.vercel.app", "http://localhost:5173"]


def test_rate_limit(client, monkeypatch):
    monkeypatch.setattr(api_main, "RUNS_PER_HOUR", 1)
    with client.stream("POST", "/api/runs", json={"request": "Data Analyst, Austin", "auto_approve": True}) as r:
        events(r)
    assert client.post("/api/runs", json={"request": "Data Analyst, Austin"}).status_code == 429


def test_warm_answers_at_once_and_throttles(client, monkeypatch):
    calls = []
    monkeypatch.setattr(api_main, "_warm_openai", lambda: calls.append("openai"))
    monkeypatch.setattr(api_main, "_last_warm", 0.0)
    assert client.post("/api/warm").json() == {"ok": True}
    assert client.post("/api/warm").json() == {"ok": True}  # within 60 s: no second warm-up
    time.sleep(0.2)
    assert calls == ["openai"]
