"""Backend tests for streaming SSE and cross-session memory.

Covers:
- POST /api/agent/chat/stream (SSE token-by-token with done marker)
- POST /api/agent/chat with stable session_id => context accumulates
"""
import os
import json
import uuid
import time
import pytest
import requests

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL", "https://content-builder-126.preview.emergentagent.com"
).rstrip("/")
TIMEOUT = 90


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------------- Streaming SSE ----------------
def test_stream_sse_spark_chunks(session):
    """POST /api/agent/chat/stream should yield multiple 'data: {delta:...}' events
    and finish with 'data: {done: true, session_id: ...}'."""
    url = f"{BASE_URL}/api/agent/chat/stream"
    payload = {"agent_id": "spark", "message": "Idee veloci per una barca"}

    with session.post(url, json=payload, stream=True, timeout=TIMEOUT) as r:
        assert r.status_code == 200, r.text
        ctype = r.headers.get("content-type", "")
        assert "text/event-stream" in ctype, f"Wrong content-type: {ctype}"

        deltas = []
        done_evt = None
        for raw_line in r.iter_lines(decode_unicode=True):
            if not raw_line:
                continue
            if not raw_line.startswith("data: "):
                continue
            payload_str = raw_line[len("data: "):]
            try:
                evt = json.loads(payload_str)
            except json.JSONDecodeError:
                pytest.fail(f"Invalid JSON in SSE line: {raw_line!r}")
            if "delta" in evt:
                deltas.append(evt["delta"])
            elif evt.get("done"):
                done_evt = evt
                break
            elif "error" in evt:
                pytest.fail(f"Stream error event: {evt}")

        assert len(deltas) >= 3, f"Expected >=3 delta chunks, got {len(deltas)}: {deltas!r}"
        assert done_evt is not None, "Missing terminating done event"
        assert done_evt.get("done") is True
        assert isinstance(done_evt.get("session_id"), str) and len(done_evt["session_id"]) > 0
        combined = "".join(deltas)
        assert len(combined) > 0


# ---------------- Cross-session memory ----------------
def test_session_memory_accumulates_context(session):
    """Two POST /api/agent/chat with the same session_id => model should remember."""
    sid = f"proj-barca-test-{uuid.uuid4().hex[:8]}"
    url = f"{BASE_URL}/api/agent/chat"

    # 1st message: establish a fact
    r1 = session.post(url, json={
        "agent_id": "overseer",
        "session_id": sid,
        "message": "Ricorda questo: il mio progetto si chiama Aurora. Confermami che hai capito."
    }, timeout=TIMEOUT)
    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1["session_id"] == sid
    assert isinstance(d1["output"], str) and len(d1["output"]) > 0

    # small pause to let Gemini persist context
    time.sleep(1.0)

    # 2nd message: ask back. Model must recall "Aurora".
    r2 = session.post(url, json={
        "agent_id": "overseer",
        "session_id": sid,
        "message": "Come si chiamava il mio progetto? Rispondi con UNA sola parola."
    }, timeout=TIMEOUT)
    assert r2.status_code == 200, r2.text
    d2 = r2.json()
    assert d2["session_id"] == sid
    out = d2["output"]
    assert "Aurora" in out, f"Cross-session memory failed. Output={out!r}"
