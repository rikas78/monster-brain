"""Backend tests for SIM IS REAL · Monster Brain agents endpoints.

Covers:
- GET /api/agent/health
- POST /api/agent/chat (spark, analytica, orderly, overseer, invalid agent_id, session echo)
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://content-builder-126.preview.emergentagent.com").rstrip("/")
TIMEOUT = 60  # LLM can be slow


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------- Health ----------
def test_agent_health(session):
    r = session.get(f"{BASE_URL}/api/agent/health", timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("status") == "ok"
    assert data.get("model") == "gemini-3-flash-preview"
    assert data.get("key_present") is True


# ---------- helper ----------
def _chat(session, agent_id, message, project_name=None, session_id=None):
    payload = {"agent_id": agent_id, "message": message}
    if project_name:
        payload["project_name"] = project_name
    if session_id:
        payload["session_id"] = session_id
    return session.post(f"{BASE_URL}/api/agent/chat", json=payload, timeout=TIMEOUT)


# ---------- Spark ----------
def test_chat_spark_italian(session):
    r = _chat(session, "spark", "Dammi 2 idee per una barca")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["agent_id"] == "spark"
    assert isinstance(data["output"], str) and len(data["output"]) > 0
    assert "Spark" in data["output"], f"Output missing 'Spark' signature: {data['output']!r}"
    assert "session_id" in data and len(data["session_id"]) > 0
    assert "ts" in data


# ---------- Analytica ----------
def test_chat_analytica(session):
    r = _chat(session, "analytica", "Analizza i dati di vendita di una piccola barca")
    assert r.status_code == 200, r.text
    data = r.json()
    assert "Analytica" in data["output"], f"Output: {data['output']!r}"


# ---------- Orderly ----------
def test_chat_orderly_checklist(session):
    r = _chat(session, "orderly", "Crea checklist montaggio elica")
    assert r.status_code == 200, r.text
    data = r.json()
    assert "Orderly" in data["output"], f"Output: {data['output']!r}"


# ---------- Overseer with project_name ----------
def test_chat_overseer_with_project(session):
    r = _chat(session, "overseer", "Ciao", project_name="Barca")
    assert r.status_code == 200, r.text
    data = r.json()
    out = data["output"]
    # The output should either contain the Overseer signature OR reference the project context
    assert ("Overseer" in out) or ("Barca" in out), f"Output: {out!r}"


# ---------- Invalid agent_id → fallback (DEFAULT_PROMPT) ----------
def test_chat_invalid_agent_id_fallback(session):
    r = _chat(session, "pippo", "Saluta in italiano in una riga")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["agent_id"] == "pippo"
    assert isinstance(data["output"], str) and len(data["output"]) > 0


# ---------- session_id echo & generation ----------
def test_session_id_generated_when_not_passed(session):
    r = _chat(session, "spark", "ping")
    assert r.status_code == 200
    sid = r.json()["session_id"]
    assert sid and len(sid) >= 8


def test_session_id_echoed_when_passed(session):
    custom = f"TEST_{uuid.uuid4()}"
    r = _chat(session, "spark", "ping", session_id=custom)
    assert r.status_code == 200
    assert r.json()["session_id"] == custom
