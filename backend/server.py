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
from typing import List, Optional
import uuid
from datetime import datetime, timezone

from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone
from agents_prompts import get_prompt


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

class AgentChatResponse(BaseModel):
    agent_id: str
    output: str
    session_id: str
    ts: str

@api_router.post("/agent/chat", response_model=AgentChatResponse)
async def agent_chat(req: AgentChatRequest):
    """Chiama un agente (Keeper/Evoker/Overseer) tramite Gemini 3 Flash."""
    session_id = req.session_id or str(uuid.uuid4())
    try:
        chat = _build_chat(req.agent_id, session_id, req.project_name)
        user_msg = UserMessage(text=req.message)
        result = await chat.send_message(user_msg)
        text = result if isinstance(result, str) else str(result)
    except Exception as e:
        logging.exception("LLM call failed")
        raise HTTPException(status_code=500, detail=f"LLM error: {e}")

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


def _build_chat(agent_id: str, session_id: str, project_name: Optional[str]) -> LlmChat:
    sys_prompt = get_prompt(agent_id)
    if project_name:
        sys_prompt += f"\n\nContesto: l'utente sta lavorando sul progetto **{project_name}**."
    return LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=sys_prompt,
    ).with_model("gemini", "gemini-3-flash-preview")


@api_router.post("/agent/chat/stream")
async def agent_chat_stream(req: AgentChatRequest):
    """Versione streaming SSE — token-by-token per UX a basso silenzio."""
    session_id = req.session_id or str(uuid.uuid4())

    async def event_gen():
        try:
            chat = _build_chat(req.agent_id, session_id, req.project_name)
            user_msg = UserMessage(text=req.message)
            async for ev in chat.stream_message(user_msg):
                if isinstance(ev, TextDelta):
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            yield f"data: {json.dumps({'done': True, 'session_id': session_id})}\n\n"
        except Exception as e:
            logging.exception("LLM stream failed")
            yield f"data: {json.dumps({'error': str(e), 'session_id': session_id})}\n\n"

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


# Include the router in the main app
app.include_router(api_router)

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

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()