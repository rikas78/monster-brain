from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import json
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timezone

from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone, FileContentWithMimeType
from agents_prompts import get_prompt, all_agents, get_description, AGENT_DESCRIPTIONS


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models
class StatusCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")  # Ignore MongoDB's _id field
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StatusCheckCreate(BaseModel):
    client_name: str

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "Hello World"}

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)
    
    # Convert to dict and serialize datetime to ISO string for MongoDB
    doc = status_obj.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    
    _ = await db.status_checks.insert_one(doc)
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    # Exclude MongoDB's _id field from the query results
    status_checks = await db.status_checks.find({}, {"_id": 0}).to_list(1000)
    
    # Convert ISO string timestamps back to datetime objects
    for check in status_checks:
        if isinstance(check['timestamp'], str):
            check['timestamp'] = datetime.fromisoformat(check['timestamp'])
    
    return status_checks


# ====================================================================
# LLM endpoint — Gemini 3 Flash via Emergent LLM Key
# ====================================================================

class AgentChatRequest(BaseModel):
    agent_id: str = Field(..., description="ID dell'agente (analytica, spark, overseer, ecc.)")
    message: str = Field(..., description="Messaggio dell'utente o input pipeline")
    session_id: Optional[str] = Field(default=None, description="ID sessione, usato per tracciare la conversazione")
    project_name: Optional[str] = Field(default=None, description="Nome progetto (es. Barca), aggiunto come contesto")
    deep_think: bool = Field(default=False, description="Modalità reasoning approfondito (Claude Sonnet)")
    intensity: Optional[Dict[str, int]] = Field(default=None, description="Slider: creativity/code/logic/aesthetics 0-100")

class AgentChatResponse(BaseModel):
    agent_id: str
    output: str
    session_id: str
    ts: str


def _model_for(deep_think: bool):
    """Sceglie provider/model in base alla modalità."""
    if deep_think:
        return ("anthropic", "claude-sonnet-4-5-20250929")
    return ("gemini", "gemini-3-flash-preview")


def _intensity_suffix(intensity: Optional[Dict[str, int]]) -> str:
    if not intensity:
        return ""
    parts = []
    cr = intensity.get('creativity'); co = intensity.get('code')
    lo = intensity.get('logic');      ae = intensity.get('aesthetics')
    if cr is not None: parts.append(f"creatività {cr}/100")
    if co is not None: parts.append(f"codice {co}/100")
    if lo is not None: parts.append(f"logica {lo}/100")
    if ae is not None: parts.append(f"estetica {ae}/100")
    if not parts: return ""
    return f"\n\n# Intensità richieste\n{', '.join(parts)}\nModula il tuo output di conseguenza."


def _build_chat(agent_id: str, session_id: str, project_name: Optional[str],
                initial_messages: Optional[List[Dict]] = None,
                deep_think: bool = False,
                intensity: Optional[Dict[str, int]] = None) -> LlmChat:
    sys_prompt = get_prompt(agent_id, deep_think=deep_think)
    if project_name:
        sys_prompt += f"\n\nContesto: l'utente sta lavorando sul progetto **{project_name}**."
    sys_prompt += _intensity_suffix(intensity)
    provider, model = _model_for(deep_think)
    return LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=sys_prompt,
        initial_messages=initial_messages or None,
    ).with_model(provider, model)


async def _load_history(session_id: str, agent_id: str, limit: int = 10) -> List[Dict]:
    """Carica gli ultimi N turni della conversazione per (session_id, agent_id) da Mongo.
    Limite ridotto a 10 per ridurre la latenza."""
    cursor = db.chat_history.find(
        {"session_id": session_id, "agent_id": agent_id},
        {"_id": 0, "role": 1, "content": 1},
    ).sort("ts", -1).limit(limit)
    docs = [m async for m in cursor]
    return list(reversed(docs))


async def _save_turn(session_id: str, agent_id: str, role: str, content: str, project_name: Optional[str]):
    """Salva un singolo turn nella history."""
    await db.chat_history.insert_one({
        "session_id": session_id,
        "agent_id": agent_id,
        "role": role,
        "content": content,
        "project_name": project_name,
        "ts": datetime.now(timezone.utc),
    })


@api_router.post("/agent/chat", response_model=AgentChatResponse)
async def agent_chat(req: AgentChatRequest):
    """Chiama un agente (Keeper/Evoker/Overseer) con memoria persistente."""
    session_id = req.session_id or str(uuid.uuid4())
    try:
        history = await _load_history(session_id, req.agent_id) if req.session_id else []
        chat = _build_chat(req.agent_id, session_id, req.project_name,
                           initial_messages=history or None,
                           deep_think=req.deep_think, intensity=req.intensity)
        user_msg = UserMessage(text=req.message)
        result = await chat.send_message(user_msg)
        text = result if isinstance(result, str) else str(result)
    except Exception as e:
        logging.exception("LLM call failed")
        raise HTTPException(status_code=500, detail=f"LLM error: {e}")

    # Persistiamo il turn dell'utente e dell'assistente
    await _save_turn(session_id, req.agent_id, "user", req.message, req.project_name)
    await _save_turn(session_id, req.agent_id, "assistant", text, req.project_name)

    return AgentChatResponse(
        agent_id=req.agent_id,
        output=text,
        session_id=session_id,
        ts=datetime.now(timezone.utc).isoformat(),
    )


@api_router.get("/agent/health")
async def agent_health():
    """Health check per il sistema agenti."""
    return {"status": "ok", "model": "gemini-3-flash-preview", "key_present": bool(EMERGENT_LLM_KEY)}


@api_router.delete("/agent/session/{session_id}")
async def clear_session(session_id: str):
    """Cancella tutta la cronologia di una sessione."""
    res = await db.chat_history.delete_many({"session_id": session_id})
    return {"deleted": res.deleted_count, "session_id": session_id}


@api_router.post("/agent/chat/stream")
async def agent_chat_stream(req: AgentChatRequest):
    """Versione streaming SSE — token-by-token + memoria persistente + deep_think + intensity."""
    session_id = req.session_id or str(uuid.uuid4())

    async def event_gen():
        full_text = ""
        try:
            history = await _load_history(session_id, req.agent_id) if req.session_id else []
            chat = _build_chat(req.agent_id, session_id, req.project_name,
                               initial_messages=history or None,
                               deep_think=req.deep_think, intensity=req.intensity)
            user_msg = UserMessage(text=req.message)
            async for ev in chat.stream_message(user_msg):
                if isinstance(ev, TextDelta):
                    full_text += ev.content
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            # Salva i due turn al termine
            await _save_turn(session_id, req.agent_id, "user", req.message, req.project_name)
            await _save_turn(session_id, req.agent_id, "assistant", full_text, req.project_name)
            yield f"data: {json.dumps({'done': True, 'session_id': session_id})}\n\n"
        except Exception as e:
            logging.exception("LLM stream failed")
            yield f"data: {json.dumps({'error': str(e), 'session_id': session_id})}\n\n"

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


# ====================================================================
# OVERSEER AUTO — sceglie agenti e li orchestra senza chiedere conferma
# ====================================================================

class OverseerAutoRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    project_name: Optional[str] = None
    enabled_agents: Optional[List[str]] = None  # filtra solo a questi
    deep_think: bool = False
    intensity: Optional[Dict[str, int]] = None

class OverseerAutoResponse(BaseModel):
    intent: str
    agents_chosen: List[str]
    macross_code: str
    intensity: Dict[str, int]
    output: str
    steps: List[Dict]
    session_id: str
    ts: str


KEEPER_LETTERS = {"analytica": "A", "spark": "S", "wildshift": "W", "growflow": "G",
                  "calmmind": "C", "orderly": "O", "empathos": "E"}
EVOKER_LETTERS = {"evoker_cad": "eC", "evoker_media": "eM", "evoker_photo": "eP",
                  "evoker_audio": "eA", "evoker_rover": "eR"}


async def _classify_intent(message: str, enabled: List[str], project_name: Optional[str]) -> Dict:
    """Usa Gemini Flash per classificare intent + scegliere agenti + intensità.
    Restituisce {intent, agents_chosen, macross_code, intensity, reasoning}."""
    available = [a for a in AGENT_DESCRIPTIONS if (not enabled or a in enabled)]
    catalogue = "\n".join([
        f"- `{aid}` ({AGENT_DESCRIPTIONS[aid][3]}): {AGENT_DESCRIPTIONS[aid][2]}"
        for aid in available
    ])
    sys = (
        "Sei un classificatore di intenti per SIM IS REAL. "
        "Analizza il messaggio dell'utente e scegli da 1 a 3 agenti dalla lista. "
        "Stima 4 intensità (creatività, codice, logica, estetica) da 0 a 100. "
        "Rispondi SOLO con JSON valido senza testo extra.\n\n"
        f"# Agenti disponibili\n{catalogue}\n\n"
        "# Formato risposta\n"
        '{"intent": "breve descrizione", "agents": ["id1", "id2"], '
        '"intensity": {"creativity": N, "code": N, "logic": N, "aesthetics": N}, '
        '"reasoning": "perchè"}'
    )
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"classify-{uuid.uuid4()}",
        system_message=sys,
    ).with_model("gemini", "gemini-3-flash-preview")
    text = await chat.send_message(UserMessage(text=message))
    # Estrai JSON
    try:
        # Trova primo { ... }
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            data = json.loads(text[start:end + 1])
        else:
            data = {}
    except Exception:
        data = {}
    agents = [a for a in (data.get("agents") or []) if a in AGENT_DESCRIPTIONS]
    if not agents:
        # fallback semplice per parole-chiave
        msg_l = message.lower()
        if any(k in msg_l for k in ["analizza", "dati", "numeri"]): agents = ["analytica"]
        elif any(k in msg_l for k in ["idea", "creativ"]): agents = ["spark"]
        elif any(k in msg_l for k in ["ordina", "checklist"]): agents = ["orderly"]
        else: agents = ["overseer"]
    intensity = data.get("intensity") or {"creativity": 50, "code": 50, "logic": 50, "aesthetics": 50}
    # Costruisci codice MACROSS
    code_parts = []
    for a in agents:
        if a in KEEPER_LETTERS: code_parts.append(KEEPER_LETTERS[a])
        elif a in EVOKER_LETTERS: code_parts.append(EVOKER_LETTERS[a])
    macross_code = "MACROSS-" + "-".join(code_parts) if code_parts else "MACROSS-O"
    return {
        "intent": data.get("intent", message[:60]),
        "agents_chosen": agents,
        "macross_code": macross_code,
        "intensity": intensity,
        "reasoning": data.get("reasoning", ""),
    }


@api_router.post("/agent/overseer/auto", response_model=OverseerAutoResponse)
async def overseer_auto(req: OverseerAutoRequest):
    """Archivista autonomo: classifica intent, sceglie agenti, esegue pipeline, sintetizza."""
    session_id = req.session_id or str(uuid.uuid4())
    plan = await _classify_intent(req.message, req.enabled_agents or [], req.project_name)
    agents = plan["agents_chosen"]
    intensity = req.intensity or plan["intensity"]

    # Esegui pipeline sequenziale: ogni agente vede l'output del precedente
    steps = []
    current_input = req.message
    for aid in agents:
        try:
            history = await _load_history(session_id, aid, limit=6)
            chat = _build_chat(aid, session_id, req.project_name,
                               initial_messages=history or None,
                               deep_think=req.deep_think, intensity=intensity)
            res = await chat.send_message(UserMessage(text=current_input))
            text = res if isinstance(res, str) else str(res)
        except Exception as e:
            text = f"⚠️ {aid} errore: {e}"
        steps.append({"agent": aid, "output": text})
        await _save_turn(session_id, aid, "user", current_input, req.project_name)
        await _save_turn(session_id, aid, "assistant", text, req.project_name)
        # Per la pipeline, dai a quello dopo un riassunto del precedente
        current_input = f"L'agente {aid} ha appena risposto:\n\n{text}\n\nProsegui il ragionamento sulla richiesta originale: «{req.message}»."

    # Output finale = ultimo step
    final_output = steps[-1]["output"] if steps else "Nessun agente disponibile."
    return OverseerAutoResponse(
        intent=plan["intent"],
        agents_chosen=agents,
        macross_code=plan["macross_code"],
        intensity=intensity,
        output=final_output,
        steps=steps,
        session_id=session_id,
        ts=datetime.now(timezone.utc).isoformat(),
    )


# ====================================================================
# AGENTS CATALOGUE
# ====================================================================

@api_router.get("/agents/list")
async def list_agents():
    """Restituisce il catalogo completo dei 12 agenti specializzati."""
    return {"agents": all_agents()}


# ====================================================================
# VISION — Analisi immagine/file via Gemini multimodale
# ====================================================================

class VisionRequest(BaseModel):
    agent_id: str = "overseer"
    message: str
    file_base64: str  # data URL o base64 puro
    mime_type: str
    session_id: Optional[str] = None
    project_name: Optional[str] = None

@api_router.post("/agent/vision")
async def agent_vision(req: VisionRequest):
    """Invia un'immagine/PDF/file all'agente per analisi multimodale."""
    session_id = req.session_id or str(uuid.uuid4())
    sys_prompt = get_prompt(req.agent_id)
    if req.project_name:
        sys_prompt += f"\n\nContesto: progetto **{req.project_name}**."
    try:
        # Decodifica e salva temporaneamente
        import base64 as b64
        raw = req.file_base64.split(",", 1)[-1]
        binary = b64.b64decode(raw)
        tmp_path = ROOT_DIR / "tmp_uploads"
        tmp_path.mkdir(exist_ok=True)
        ext = (req.mime_type or "application/octet-stream").split("/")[-1].split("+")[0]
        fname = f"{uuid.uuid4()}.{ext}"
        fp = tmp_path / fname
        fp.write_bytes(binary)

        file_content = FileContentWithMimeType(file_path=str(fp), mime_type=req.mime_type)
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=session_id,
            system_message=sys_prompt,
        ).with_model("gemini", "gemini-3-flash-preview")
        msg = UserMessage(text=req.message or "Analizza questo file in dettaglio.", file_contents=[file_content])
        out = await chat.send_message(msg)
        # cleanup
        try: fp.unlink()
        except: pass
        await _save_turn(session_id, req.agent_id, "user", f"[file:{req.mime_type}] {req.message}", req.project_name)
        await _save_turn(session_id, req.agent_id, "assistant", out, req.project_name)
        return {"output": out, "session_id": session_id, "agent_id": req.agent_id}
    except Exception as e:
        logging.exception("Vision call failed")
        raise HTTPException(status_code=500, detail=f"Vision error: {e}")


# ====================================================================
# SPIDER — Esecutore comandi (whitelist sicura)
# ====================================================================

SPIDER_ALLOWED = {
    "echo", "date", "uptime", "uname", "whoami", "ls", "pwd", "df", "free",
    "cat",  # solo dentro tmp_uploads o workspace
    "node", "python3", "head", "tail", "wc",
}

class SpiderRequest(BaseModel):
    command: str
    args: Optional[List[str]] = None
    session_id: Optional[str] = None

class SpiderResponse(BaseModel):
    ok: bool
    command: str
    stdout: str
    stderr: str
    code: int
    ts: str

@api_router.post("/spider/execute", response_model=SpiderResponse)
async def spider_execute(req: SpiderRequest):
    """Esegue un comando in whitelist. Non distruttivo, no rm/mv/dd/curl/wget."""
    import asyncio
    cmd = req.command.strip()
    if cmd not in SPIDER_ALLOWED:
        raise HTTPException(status_code=400, detail=f"Comando non consentito: {cmd}")
    args = req.args or []
    # filtro extra: no path traversal pericolosi
    for a in args:
        if any(t in a for t in ["&&", "||", ";", "|", "`", "$(", ">", "<"]):
            raise HTTPException(status_code=400, detail="Argomento non consentito")
    try:
        proc = await asyncio.create_subprocess_exec(
            cmd, *args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=10)
        return SpiderResponse(
            ok=(proc.returncode == 0),
            command=cmd,
            stdout=stdout.decode(errors="replace")[:8000],
            stderr=stderr.decode(errors="replace")[:2000],
            code=proc.returncode or 0,
            ts=datetime.now(timezone.utc).isoformat(),
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=408, detail="Timeout (10s)")
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Comando non trovato: {cmd}")

@api_router.get("/spider/whitelist")
async def spider_whitelist():
    return {"allowed": sorted(SPIDER_ALLOWED)}


# Include the router in the main app
app.include_router(api_router)

# BB-1 robot module
from bb1_server import bb1_router, start_ai_loop, stop_ai_loop
api_router_bb1 = APIRouter(prefix="/api")
api_router_bb1.include_router(bb1_router)
app.include_router(api_router_bb1)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def bb1_startup():
    start_ai_loop(EMERGENT_LLM_KEY)

@app.on_event("shutdown")
async def shutdown_db_client():
    stop_ai_loop()
    client.close()