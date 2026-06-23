"""
BB-1 / Big Brain One — Backend module
- WebSocket endpoint per il client Raspberry (camera + motori PiCar-X)
- Endpoint REST per comandi e stato dal frontend SIM IS REAL
- Loop AI di alto livello (follow-me, explore, patrol) che usa Gemini Vision
  per decidere il prossimo comando motori a partire dal frame ricevuto
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List
from datetime import datetime, timezone
import asyncio
import json
import base64
import os
import logging
import uuid
from pathlib import Path

from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType

bb1_router = APIRouter(prefix="/bb1")
log = logging.getLogger("bb1")

# ============================================================
# Stato condiviso (single-robot per ora; pronto per multi-robot)
# ============================================================

class RobotState:
    """Stato del robot BB-1 attualmente connesso."""

    def __init__(self):
        self.ws: Optional[WebSocket] = None
        self.connected: bool = False
        self.mode: str = "idle"  # idle | manual | follow_me | explore | patrol
        self.last_frame_b64: Optional[str] = None
        self.last_frame_ts: Optional[str] = None
        self.last_sensors: Dict[str, Any] = {}
        self.last_ai_decision: Optional[Dict[str, Any]] = None
        self.log: List[Dict[str, Any]] = []
        self.client_id: Optional[str] = None
        self.lock = asyncio.Lock()

    def add_log(self, event: str, data: Optional[Dict] = None):
        entry = {"ts": datetime.now(timezone.utc).isoformat(), "event": event, "data": data or {}}
        self.log.append(entry)
        if len(self.log) > 200:
            self.log = self.log[-200:]

    def snapshot(self) -> Dict[str, Any]:
        return {
            "connected": self.connected,
            "client_id": self.client_id,
            "mode": self.mode,
            "last_frame_b64": self.last_frame_b64,
            "last_frame_ts": self.last_frame_ts,
            "last_sensors": self.last_sensors,
            "last_ai_decision": self.last_ai_decision,
        }


ROBOT = RobotState()


# ============================================================
# Pydantic models per HTTP
# ============================================================

class CommandRequest(BaseModel):
    action: str = Field(..., description="forward | backward | left | right | stop | servo")
    speed: Optional[int] = Field(default=0, description="-100..100")
    angle: Optional[int] = Field(default=0, description="-90..90 (sterzo)")
    duration_ms: Optional[int] = Field(default=400, description="durata del comando in ms")
    params: Optional[Dict[str, Any]] = None


class ModeRequest(BaseModel):
    mode: str  # idle | manual | follow_me | explore | patrol


# ============================================================
# Helpers per inoltrare al WS del robot
# ============================================================

async def _send_to_robot(payload: Dict[str, Any]) -> bool:
    """Invia un payload JSON al robot via WebSocket. Ritorna True se ok."""
    if not ROBOT.ws or not ROBOT.connected:
        return False
    try:
        await ROBOT.ws.send_json(payload)
        return True
    except Exception as e:
        log.warning("send_to_robot failed: %s", e)
        ROBOT.connected = False
        return False


# ============================================================
# AI Loop — modalità autonome basate su Gemini Vision
# ============================================================

AI_LOOP_INTERVAL = 1.5  # secondi tra una decisione e l'altra
_ai_task: Optional[asyncio.Task] = None


async def _ai_decide(frame_b64: str, sensors: Dict, mode: str, emergent_key: str) -> Dict[str, Any]:
    """Chiede a Gemini Flash quale comando dare in base al frame attuale + sensori + modalità.
    Restituisce un dict {action, speed, angle, reasoning}."""
    tmp_path = Path("/tmp/bb1_frames")
    tmp_path.mkdir(exist_ok=True)
    fp = tmp_path / f"frame-{uuid.uuid4()}.jpg"
    try:
        fp.write_bytes(base64.b64decode(frame_b64))
        file_content = FileContentWithMimeType(file_path=str(fp), mime_type="image/jpeg")

        sys_prompt = (
            "Sei il cervello visivo di BB-1, un robot PiCar-X che vede attraverso una camera USB. "
            "Ricevi un frame e i sensori, devi decidere il prossimo comando motori. "
            "REGOLE DI SICUREZZA SACRE:\n"
            "1. Se 'obstacle_cm' < 25, fermati IMMEDIATAMENTE (action=stop, speed=0).\n"
            "2. Velocità massima: 50.\n"
            "3. Niente comandi rischiosi per persone o oggetti fragili.\n\n"
            "Modalità correnti:\n"
            "- idle: rispondi sempre action=stop\n"
            "- follow_me: rileva una persona nel frame; se al centro, vai avanti (forward, speed 30); "
            "se a sinistra del frame, sterza a sinistra (action=left, angle=-25, speed 20); "
            "se a destra, action=right, angle=25, speed 20. Se non vedi persone, action=stop.\n"
            "- explore: vai avanti speed 35 se non ci sono ostacoli vicini; se vedi un ostacolo "
            "(parete, oggetto grosso) gira a sinistra o destra in base allo spazio.\n"
            "- patrol: pattuglia continua a sterzata alternata, ferma se vedi un volto.\n\n"
            "Rispondi SOLO con JSON valido:\n"
            '{"action": "forward|backward|left|right|stop", "speed": -50..50, "angle": -45..45, '
            '"reasoning": "max 1 frase"}'
        )

        chat = LlmChat(
            api_key=emergent_key,
            session_id=f"bb1-{uuid.uuid4()}",
            system_message=sys_prompt,
        ).with_model("gemini", "gemini-3-flash-preview")
        prompt = f"Modalità: **{mode}**. Sensori: {json.dumps(sensors)}. Cosa faccio adesso?"
        msg = UserMessage(text=prompt, file_contents=[file_content])
        text = await chat.send_message(msg)

        try:
            s = text.find("{"); e = text.rfind("}")
            data = json.loads(text[s:e + 1]) if s >= 0 else {}
        except Exception:
            data = {}
        action = data.get("action") or "stop"
        speed = max(-50, min(50, int(data.get("speed") or 0)))
        angle = max(-45, min(45, int(data.get("angle") or 0)))
        return {
            "action": action,
            "speed": speed,
            "angle": angle,
            "reasoning": data.get("reasoning", ""),
        }
    finally:
        try: fp.unlink()
        except: pass


async def _ai_loop(emergent_key: str):
    """Loop in background che osserva ROBOT.last_frame e invia comandi via WS."""
    log.info("BB-1 AI loop started")
    while True:
        try:
            await asyncio.sleep(AI_LOOP_INTERVAL)
            if not ROBOT.connected:
                continue
            if ROBOT.mode in ("idle", "manual"):
                continue
            if not ROBOT.last_frame_b64:
                continue

            # SAFETY: stop immediato se ostacolo troppo vicino
            obs = ROBOT.last_sensors.get("obstacle_cm")
            if isinstance(obs, (int, float)) and obs < 25:
                cmd = {"action": "stop", "speed": 0, "angle": 0, "reasoning": "SAFETY: obstacle <25cm"}
            else:
                cmd = await _ai_decide(ROBOT.last_frame_b64, ROBOT.last_sensors, ROBOT.mode, emergent_key)

            ROBOT.last_ai_decision = cmd
            await _send_to_robot({"type": "command", **cmd})
            ROBOT.add_log("ai_command", cmd)
        except asyncio.CancelledError:
            break
        except Exception as e:
            log.exception("AI loop error: %s", e)
            await asyncio.sleep(2)


def start_ai_loop(emergent_key: str):
    global _ai_task
    if _ai_task and not _ai_task.done():
        return
    _ai_task = asyncio.create_task(_ai_loop(emergent_key))


def stop_ai_loop():
    global _ai_task
    if _ai_task:
        _ai_task.cancel()
        _ai_task = None


# ============================================================
# WebSocket: il client Raspberry si connette qui
# ============================================================

@bb1_router.websocket("/ws")
async def bb1_ws(websocket: WebSocket):
    """Il client Raspberry mantiene questa connessione aperta:
       - manda frame camera (base64 jpeg) + sensori ogni ~500ms
       - riceve comandi motori (forward/backward/left/right/stop)"""
    await websocket.accept()
    ROBOT.ws = websocket
    ROBOT.connected = True
    ROBOT.client_id = str(uuid.uuid4())[:8]
    ROBOT.add_log("connected", {"client_id": ROBOT.client_id})
    log.info("BB-1 connected: %s", ROBOT.client_id)
    try:
        await websocket.send_json({"type": "hello", "client_id": ROBOT.client_id})
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            mtype = msg.get("type")
            if mtype == "frame":
                ROBOT.last_frame_b64 = msg.get("data")
                ROBOT.last_frame_ts = datetime.now(timezone.utc).isoformat()
            elif mtype == "sensors":
                ROBOT.last_sensors = msg.get("data") or {}
            elif mtype == "ack":
                # ack a un comando
                pass
            elif mtype == "log":
                ROBOT.add_log("client_log", {"msg": msg.get("msg")})
    except WebSocketDisconnect:
        log.info("BB-1 disconnected")
    except Exception as e:
        log.exception("ws error: %s", e)
    finally:
        ROBOT.connected = False
        ROBOT.ws = None
        ROBOT.add_log("disconnected", {})


# ============================================================
# REST API per il frontend
# ============================================================

@bb1_router.get("/state")
async def bb1_state():
    return ROBOT.snapshot()


@bb1_router.get("/logs")
async def bb1_logs():
    return {"log": ROBOT.log[-100:]}


@bb1_router.post("/command")
async def bb1_command(req: CommandRequest):
    """Comando manuale al robot dal frontend."""
    if not ROBOT.connected:
        raise HTTPException(status_code=503, detail="BB-1 non connesso")
    ROBOT.mode = "manual"
    payload = {
        "type": "command",
        "action": req.action,
        "speed": req.speed or 0,
        "angle": req.angle or 0,
        "duration_ms": req.duration_ms or 400,
    }
    if req.params:
        payload["params"] = req.params
    ok = await _send_to_robot(payload)
    ROBOT.last_ai_decision = {**payload, "reasoning": "manual user"}
    ROBOT.add_log("manual_command", payload)
    return {"ok": ok, "sent": payload}


@bb1_router.post("/mode")
async def bb1_mode(req: ModeRequest):
    """Cambia la modalità AI del robot."""
    valid = {"idle", "manual", "follow_me", "explore", "patrol"}
    if req.mode not in valid:
        raise HTTPException(status_code=400, detail=f"mode invalida ({req.mode}); valide: {valid}")
    ROBOT.mode = req.mode
    if req.mode in ("idle",) and ROBOT.connected:
        await _send_to_robot({"type": "command", "action": "stop", "speed": 0, "angle": 0})
    ROBOT.add_log("mode_change", {"mode": req.mode})
    return {"ok": True, "mode": ROBOT.mode}


@bb1_router.post("/emergency_stop")
async def bb1_emergency_stop():
    ROBOT.mode = "idle"
    if ROBOT.connected:
        await _send_to_robot({"type": "command", "action": "stop", "speed": 0, "angle": 0})
    ROBOT.add_log("emergency_stop", {})
    return {"ok": True}


# ============================================================
# Endpoint per scaricare il client Python da eseguire sul Raspberry
# ============================================================

CLIENT_PATH = Path(__file__).parent / "bb1_client.py"


@bb1_router.get("/client")
async def bb1_client_source():
    """Restituisce il codice sorgente del client Python per il Raspberry."""
    if CLIENT_PATH.exists():
        return {
            "filename": "bb1_client.py",
            "source": CLIENT_PATH.read_text(),
            "instructions": (
                "# Setup su Raspberry Pi:\n"
                "pip3 install websockets opencv-python numpy face_recognition\n"
                "# (face_recognition richiede cmake + dlib)\n"
                "# Esegui:\n"
                "BB1_WS_URL=wss://<tuo-backend>/api/bb1/ws \\\n"
                "  PICARX_MODULE=picarx \\\n"
                "  python3 bb1_client.py\n"
            ),
        }
    raise HTTPException(status_code=404, detail="bb1_client.py non trovato sul backend")
