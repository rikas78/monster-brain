"""Iteration-3 re-test: cross-session memory fix + DELETE session endpoint.

Covers:
- DELETE /api/agent/session/{id} returns {deleted, session_id}
- After DELETE then 2 chats with same session_id, the model recalls the fact (Atlante)
- A fresh DELETE wipes memory: subsequent chat does NOT recall prior fact
"""
import os
import uuid
import time
import requests
import pytest

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL", "https://content-builder-126.preview.emergentagent.com"
).rstrip("/")
TIMEOUT = 90


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


def _chat(s, sid, msg, agent_id="overseer", project_name=None):
    payload = {"agent_id": agent_id, "session_id": sid, "message": msg}
    if project_name:
        payload["project_name"] = project_name
    return s.post(f"{BASE_URL}/api/agent/chat", json=payload, timeout=TIMEOUT)


def test_delete_session_endpoint_shape(s):
    sid = f"sess-fix-mem-{uuid.uuid4().hex[:8]}"
    # Seed 1 turn
    r = _chat(s, sid, "Ping di test", agent_id="spark")
    assert r.status_code == 200, r.text
    # Delete
    d = s.delete(f"{BASE_URL}/api/agent/session/{sid}", timeout=15)
    assert d.status_code == 200, d.text
    body = d.json()
    assert "deleted" in body and "session_id" in body
    assert body["session_id"] == sid
    assert isinstance(body["deleted"], int)
    assert body["deleted"] >= 2  # user + assistant turn saved


def test_cross_session_memory_persists_atlante(s):
    """Spec test from review_request: same session_id remembers 'Atlante'."""
    sid = f"sess-fix-mem-{uuid.uuid4().hex[:8]}"

    # Pre-clean
    s.delete(f"{BASE_URL}/api/agent/session/{sid}", timeout=15)

    # Turn 1: establish fact
    r1 = _chat(
        s, sid,
        "Il mio progetto è Atlante, una sedia ergonomica. Confermami in una riga.",
        agent_id="overseer",
        project_name="Atlante",
    )
    assert r1.status_code == 200, r1.text
    assert r1.json()["session_id"] == sid

    time.sleep(1.0)

    # Turn 2: ask back
    r2 = _chat(
        s, sid,
        "Come si chiama il mio progetto? Rispondi solo col nome.",
        agent_id="overseer",
        project_name="Atlante",
    )
    assert r2.status_code == 200, r2.text
    out = r2.json()["output"]
    assert "Atlante" in out, f"Memory FAIL. Got: {out!r}"


def test_delete_then_forget(s):
    """After DELETE, the same session_id should NOT remember the previous fact."""
    sid = f"sess-fix-mem-{uuid.uuid4().hex[:8]}"
    s.delete(f"{BASE_URL}/api/agent/session/{sid}", timeout=15)

    # Seed a memorable fact
    r1 = _chat(
        s, sid,
        "Il mio progetto è Atlante, una sedia ergonomica.",
        agent_id="overseer",
    )
    assert r1.status_code == 200

    # Wipe history
    d = s.delete(f"{BASE_URL}/api/agent/session/{sid}", timeout=15)
    assert d.status_code == 200
    assert d.json()["deleted"] >= 2

    time.sleep(1.0)

    # Ask back -> should NOT remember Atlante (no prior context)
    r2 = _chat(
        s, sid,
        "Come si chiama il mio progetto? Rispondi solo col nome se lo sai, altrimenti dimmi che non lo sai.",
        agent_id="overseer",
    )
    assert r2.status_code == 200
    out = r2.json()["output"]
    # Best-effort: model shouldn't confidently say "Atlante"; allow either no-name or explicit unknown.
    assert "Atlante" not in out, (
        f"Memory should have been wiped, but model still says Atlante. Output={out!r}"
    )
