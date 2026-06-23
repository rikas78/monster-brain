"""
Iteration 4 — full backend regression for SIM IS REAL.
Covers:
 - /api/agents/list (12 agents catalogue)
 - /api/agent/overseer/auto (intent classification + pipeline)
 - /api/agent/chat with deep_think + intensity (Claude Sonnet)
 - /api/spider/execute + whitelist
 - /api/bb1/* (state, command 503, mode, client)
 - /api/bb1/ws (WebSocket: hello, sensors, frame update last_*)
"""
import os
import json
import base64
import asyncio
import pytest
import requests
import websockets

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
WS_URL = BASE_URL.replace('https://', 'wss://').replace('http://', 'ws://') + '/api/bb1/ws'

KEEPER_IDS = {"analytica", "spark", "wildshift", "growflow", "empathos", "calmmind", "orderly"}
EVOKER_IDS = {"evoker_cad", "evoker_media", "evoker_photo", "evoker_audio", "evoker_rover"}


# ============== AGENTS CATALOGUE ==============
class TestAgentsList:
    def test_agents_list_returns_12(self):
        r = requests.get(f"{BASE_URL}/api/agents/list", timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "agents" in data
        agents = data["agents"]
        assert len(agents) == 12, f"expected 12 agents got {len(agents)}"

        ids = {a["id"] for a in agents}
        assert KEEPER_IDS.issubset(ids), f"missing keepers: {KEEPER_IDS - ids}"
        assert EVOKER_IDS.issubset(ids), f"missing evokers: {EVOKER_IDS - ids}"

        keepers = [a for a in agents if a["kind"] == "keeper"]
        evokers = [a for a in agents if a["kind"] == "evoker"]
        assert len(keepers) == 7
        assert len(evokers) == 5

        for a in agents:
            for k in ("id", "name", "icon", "description", "kind"):
                assert k in a and a[k], f"missing field {k} in {a}"


# ============== OVERSEER AUTO ==============
class TestOverseerAuto:
    def test_overseer_auto_barca(self):
        payload = {
            "message": "Aiutami a progettare il software per la barca",
            "project_name": "TEST_barca",
        }
        r = requests.post(f"{BASE_URL}/api/agent/overseer/auto", json=payload, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()
        for k in ("intent", "agents_chosen", "macross_code", "intensity", "output", "steps"):
            assert k in data, f"missing key {k}"
        assert isinstance(data["agents_chosen"], list) and len(data["agents_chosen"]) >= 1
        assert isinstance(data["steps"], list) and len(data["steps"]) >= 1
        assert isinstance(data["macross_code"], str) and data["macross_code"].startswith("MACROSS-")
        assert isinstance(data["output"], str) and len(data["output"]) > 0
        intensity = data["intensity"]
        for k in ("creativity", "code", "logic", "aesthetics"):
            assert k in intensity and isinstance(intensity[k], (int, float))


# ============== AGENT CHAT DEEP THINK ==============
class TestAgentChatDeep:
    def test_chat_deep_think_analytica(self):
        payload = {
            "agent_id": "analytica",
            "message": "Calcola in due frasi la differenza tra mediana e media.",
            "deep_think": True,
            "intensity": {"creativity": 80, "code": 90, "logic": 95, "aesthetics": 30},
            "session_id": "TEST_deep_iter4",
        }
        r = requests.post(f"{BASE_URL}/api/agent/chat", json=payload, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "response" in data or "output" in data or "message" in data
        out = data.get("response") or data.get("output") or data.get("message")
        assert isinstance(out, str) and len(out) > 5


# ============== SPIDER ==============
class TestSpider:
    def test_whitelist(self):
        r = requests.get(f"{BASE_URL}/api/spider/whitelist", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert "allowed" in data
        assert "echo" in data["allowed"]
        assert "rm" not in data["allowed"]

    def test_echo_ok(self):
        r = requests.post(f"{BASE_URL}/api/spider/execute",
                          json={"command": "echo", "args": ["ciao"]}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["ok"] is True
        assert data["stdout"].strip() == "ciao"
        assert data["code"] == 0

    def test_rm_forbidden(self):
        r = requests.post(f"{BASE_URL}/api/spider/execute",
                          json={"command": "rm", "args": ["-rf", "/tmp/foo"]}, timeout=10)
        assert r.status_code == 400, r.text
        # message should mention non consentito
        body = r.text.lower()
        assert "non consentito" in body or "not allowed" in body


# ============== BB-1 REST ==============
class TestBB1Rest:
    def test_state_disconnected(self):
        r = requests.get(f"{BASE_URL}/api/bb1/state", timeout=10)
        assert r.status_code == 200, r.text
        data = r.json()
        # When no robot connected: connected False (unless WS test left a stale, but ws closes on disconnect)
        assert "connected" in data
        assert "mode" in data
        # mode should be valid
        assert data["mode"] in {"idle", "manual", "follow_me", "explore", "patrol"}

    def test_command_503_when_disconnected(self):
        # ensure no robot connected at this point
        r = requests.post(f"{BASE_URL}/api/bb1/command",
                          json={"action": "forward", "speed": 30}, timeout=10)
        assert r.status_code == 503, r.text
        body = r.text.lower()
        assert "non connesso" in body or "not connected" in body

    def test_mode_follow_me(self):
        r = requests.post(f"{BASE_URL}/api/bb1/mode", json={"mode": "follow_me"}, timeout=10)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("ok") is True
        assert data.get("mode") == "follow_me"
        # verify state reflects
        r2 = requests.get(f"{BASE_URL}/api/bb1/state", timeout=10)
        assert r2.json()["mode"] == "follow_me"
        # reset
        requests.post(f"{BASE_URL}/api/bb1/mode", json={"mode": "idle"}, timeout=10)

    def test_client_source(self):
        r = requests.get(f"{BASE_URL}/api/bb1/client", timeout=10)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("filename") == "bb1_client.py"
        assert isinstance(data.get("source"), str) and len(data["source"]) > 100
        assert "instructions" in data and len(data["instructions"]) > 0


# ============== BB-1 WEBSOCKET ==============
@pytest.mark.asyncio
async def test_bb1_websocket_flow():
    """Connect, expect hello, push sensors+frame, verify /state reflects them."""
    async with websockets.connect(WS_URL, open_timeout=15) as ws:
        hello_raw = await asyncio.wait_for(ws.recv(), timeout=10)
        hello = json.loads(hello_raw)
        assert hello.get("type") == "hello"
        assert "client_id" in hello

        # Send sensors
        await ws.send(json.dumps({"type": "sensors", "data": {"obstacle_cm": 120}}))
        await asyncio.sleep(0.5)

        # Send a tiny fake frame (1x1 jpeg-ish b64 — any string is stored)
        fake_b64 = base64.b64encode(b"hello-frame-bytes").decode()
        await ws.send(json.dumps({"type": "frame", "data": fake_b64}))
        await asyncio.sleep(0.5)

        # Verify state
        loop = asyncio.get_event_loop()
        r = await loop.run_in_executor(None,
            lambda: requests.get(f"{BASE_URL}/api/bb1/state", timeout=10))
        assert r.status_code == 200
        st = r.json()
        assert st["connected"] is True
        assert st["last_sensors"].get("obstacle_cm") == 120
        assert st["last_frame_b64"] == fake_b64
    # after close, state should mark connected False soon
    await asyncio.sleep(0.5)
    r2 = requests.get(f"{BASE_URL}/api/bb1/state", timeout=10)
    assert r2.json()["connected"] is False
