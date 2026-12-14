"""Telegram bot tests: webhook secret, clarify pause as buttons, tap to resume (fake LLM/API, fake Bot API)."""
import pytest
from fastapi.testclient import TestClient

import api.main as api_main
import api.telegram as bot
from scout import config
from tests.test_graph import patched  # noqa: F401  (fixture)

CHAT = 42


@pytest.fixture
def sent(patched, monkeypatch):  # noqa: F811
    patched(60)
    api_main.graph.cache_clear()
    api_main._hits.clear()
    bot._chats.clear()
    monkeypatch.setattr(config, "TELEGRAM_BOT_TOKEN", "test-token")
    monkeypatch.setattr(config, "TELEGRAM_WEBHOOK_SECRET", "s3cret")
    calls = []

    def fake_tg(method, files=None, **params):
        calls.append((method, params, files))
        return {"message_id": len(calls)}

    monkeypatch.setattr(bot, "tg", fake_tg)
    return calls


def post(client, update, secret="s3cret"):
    return client.post("/api/telegram", json=update, headers={"X-Telegram-Bot-Api-Secret-Token": secret})


def msg(text):
    return {"message": {"chat": {"id": CHAT}, "text": text}}


def texts(calls):
    return [p.get("text", "") for m, p, _ in calls if m == "sendMessage"]


def test_rejects_wrong_secret(sent):
    assert post(TestClient(api_main.app), msg("hi"), secret="nope").status_code == 403


def test_clear_request_sends_brief_and_files(sent):
    assert post(TestClient(api_main.app), msg("Data Analyst, Austin")).status_code == 200
    assert any("Outlook:" in t for t in texts(sent))
    docs = [f["document"][0] for m, _, f in sent if m == "sendDocument"]
    assert docs == ["brief.md", "brief.json"]


def test_ambiguous_request_asks_with_buttons_then_resumes(sent):
    client = TestClient(api_main.app)
    post(client, msg("Engineer, Texas"))
    asks = [p for m, p, _ in sent if m == "sendMessage" and "reply_markup" in p]
    assert asks and asks[0]["reply_markup"]["inline_keyboard"]
    data = asks[0]["reply_markup"]["inline_keyboard"][0][0]["callback_data"]

    tap = {"callback_query": {"id": "1", "data": data, "message": {"chat": {"id": CHAT}}}}
    post(client, tap)
    assert any("Outlook:" in t for t in texts(sent))
    assert CHAT not in bot._chats  # run finished, chat state cleared


def test_typed_answer_works_too(sent):
    client = TestClient(api_main.app)
    post(client, msg("Engineer, Texas"))
    post(client, msg("Software engineer"))
    assert "→ Software engineer" in texts(sent)
    assert any("Outlook:" in t for t in texts(sent))
