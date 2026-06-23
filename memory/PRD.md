# SIM IS REAL · Monster Brain + BB-1 — Multi-Agent Workspace + Robot Brain

## Problem statement
Sistema multi-agente AI in vanilla HTML/CSS/JS + backend FastAPI con:
- Workspace creativo con sotto-progetti flottanti
- 12 agenti specializzati (7 Keeper + 5 Evoker) selezionabili per progetto
- MACROSS dinamico generato dagli agenti attivi
- Modalità AUTO (Archivista autonomo), DEEP (Claude Sonnet), BRAINSTORM (voce continua)
- Drag&drop multimodale con vision Gemini
- BB-1 robot (PiCar-X su Raspberry Pi) controllato via WebSocket + AI vision loop
- Italiano nativo, scaricabile come ZIP

## Stack
- **Frontend**: pure vanilla HTML/CSS/JS in `/app/frontend/public/monster-brain/` servito tramite shell React iframe
- **Backend**: FastAPI con `emergentintegrations 0.2.0` (Gemini 3 Flash + Claude Sonnet 4.5)
- **DB**: MongoDB (`chat_history`, `status_checks`)
- **Robot**: client Python `bb1_client.py` su Raspberry + WS endpoint

## Architettura files

```
/app/backend/
├── server.py               # FastAPI + tutti gli endpoint /api/*
├── agents_prompts.py       # 12 agent descriptions + system prompts italiani
├── bb1_server.py           # BB-1 WS endpoint + REST + AI loop Gemini Vision
├── bb1_client.py           # Client Python per Raspberry (websockets + cv2 + PiCar-X adapter)
└── .env                    # EMERGENT_LLM_KEY, MONGO_URL, DB_NAME

/app/frontend/public/monster-brain/
├── index.html              # UI completa (topbar, left rail, chat, right dock con MACROSS/INTENSITÀ/AGENTI/ENGINES)
├── style.css               # Tema + nuovi: modes/sliders/agents-chip/spider/bb1/brainstorm
├── app.js                  # State + projects + windows + chat (streaming + auto-overseer)
├── monster-extra.js        # AGENTI grid, MACROSS SVG dinamico, sliders, modes, dropzone, BB-1 panel, brainstorm
├── ui-enhancer.js          # Mic + TTS + MACROSS compile manuale
├── bootstrap.js + runner.js + bridge.js + ui-adapter.js  # Runtime engines (memory/logs/tasks/routing)
├── agents/                 # Registry + keepers
└── README_SUPER_PROMPT.txt # Specifica originale
```

## API Backend (tutti sotto `/api`)

### Agenti
- `GET /agent/health` → `{status, model, key_present}`
- `GET /agents/list` → `{agents: [{id,name,icon,description,kind}]}` (12 agenti)
- `POST /agent/chat` body `{agent_id, message, session_id?, project_name?, deep_think?, intensity?}` → memoria persistente in `chat_history`
- `POST /agent/chat/stream` → SSE token-by-token
- `POST /agent/overseer/auto` → Archivista autonomo: classifica intent → sceglie 1-3 agenti → pipeline → output con metadata
- `POST /agent/vision` body `{agent_id, message, file_base64, mime_type, ...}` → analisi multimodale Gemini
- `DELETE /agent/session/{id}` → reset memoria

### Spider (esecutore comandi)
- `POST /spider/execute` body `{command, args}` → whitelist sicura (no rm/mv/curl)
- `GET /spider/whitelist` → lista comandi consentiti

### BB-1 robot
- `WS /bb1/ws` → connessione persistente per Raspberry (frame + sensori in/comandi out)
- `GET /bb1/state` → stato corrente (connected, mode, last_frame_b64, last_sensors, last_ai_decision)
- `GET /bb1/logs` → log decisioni AI + eventi
- `POST /bb1/command` body `{action, speed, angle, duration_ms}` → comando manuale
- `POST /bb1/mode` body `{mode}` → idle | manual | follow_me | explore | patrol
- `POST /bb1/emergency_stop` → stop immediato + mode=idle
- `GET /bb1/client` → sorgente `bb1_client.py` + istruzioni setup

## Comando per Raspberry Pi (BB-1 client)

```bash
# Installazione (una tantum)
pip3 install websockets opencv-python numpy face_recognition

# Avvio (con PiCar-X esistente)
BB1_WS_URL=wss://content-builder-126.preview.emergentagent.com/api/bb1/ws \
  BB1_CAMERA_INDEX=0 \
  PICARX_MODULE=picarx \
  python3 bb1_client.py
```

`PICARX_MODULE` deve essere il nome del modulo Python PiCar-X **già esistente** sul Raspberry. Il client cerca dinamicamente la classe `Picarx` (Sunfounder) o funzioni globali `forward/backward/stop/set_dir_servo_angle`. Se non lo trova → DRY-RUN (log solo).

## What's been implemented (timeline)

### Iter 4 → Iter 5 (precedenti)
- Workspace vanilla, 12 agenti runtime, MACROSS sequenza, streaming, memoria cross-session, engine panels, multi-select send to main

### Iter 6 (23 Jun 2026) — **BB-1 + Archivista autonomo + UI dinamica completa** ✅
- [x] **12 agenti completi** esposti dal backend `/api/agents/list`; pannello AGENTI nel dock con chip colorati (blu keeper, arancione evoker)
- [x] **MACROSS dinamico SVG**: nodi cliccabili che si aggiornano in real-time quando attivi/disattivi agenti; codice (es. `MACROSS-A-S-W-G`) generato dagli agenti attivi
- [x] **Pannello AGENTI nell'engine window**: 12 card con descrizione + toggle switch + bottoni Tutti/Nessuno
- [x] **4 sliders intensità** (Creatività / Codice / Logica / Estetica 0-100) → passati come modificatore al system prompt
- [x] **Mode AUTO** (di default): chiama `/api/agent/overseer/auto` che classifica intent + sceglie agenti + esegue pipeline + restituisce metadata visibili sotto la risposta
- [x] **Mode DEEP**: passa a Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`) per ragionamento
- [x] **Mode BRAINSTORM**: overlay full-screen con orb pulsante, mic continuo, auto-send dopo 1.5s silenzio, risposta TTS, loop
- [x] **Drag&drop multimodale**: trascini foto/video/PDF → chip "📎 nome.pdf" → invio via `/api/agent/vision` (Gemini multimodale)
- [x] **Cancella progetto**: bottone 🗑 nel menu progetti, conferma, rimuove anche sub-progetti collegati
- [x] **Spider engine tab**: esegue comandi in whitelist (echo, ls, pwd, node, python3, ecc.); output colorato verde/rosso
- [x] **BB-1 engine tab**: feed camera, controlli direzionali, modalità AI, istruzioni Raspberry. Polling stato ogni 1.5s.
- [x] **bb1_server.py**: WS endpoint + REST + AI loop con Gemini Vision (follow_me/explore/patrol) + safety stop a <25cm
- [x] **bb1_client.py**: Python per Raspberry con websockets + cv2 + face_recognition opzionale + PiCar-X adapter (NON riscrive il codice motori esistente, lo importa)
- [x] **System prompts riscritti**: niente più limite "max 5 righe" o emoji forzato; risposte di lunghezza appropriata; "non rifiutare compiti"
- [x] **Memoria limitata a 10 turn** (anti-lentezza)
- [x] **Test backend 11/11 OK** (incluso WS BB-1 end-to-end); **frontend ~95% OK** (tutti i flow validati)

## Test status (23 Jun 2026 · iteration_4.json)
- Backend pytest: **11/11 OK** — agenti catalogue, overseer/auto, deep_think, spider whitelist + rm-forbidden, BB-1 state/command/mode/client, WS hello → sensors → frame → state reflection → disconnect
- Frontend Playwright: tutti i flow OK (12 chips, toggle, MACROSS update, sliders, modes, engine tabs, send AUTO con metadata, drag&drop, delete project, BB-1 controls)
- Console JS: 0 errori fatali

## Backlog / future

### P1
- Streaming overseer auto (oggi non-stream nel multi-step)
- Pipeline parallela quando possibile (oggi sequenziale → 30-60s per 3+ agenti)
- WebSocket cross-device per iPhone/Redmi/Raspberry (oggi solo Raspberry)

### P2
- Galleria asset di progetto (immagini caricate visibili nel rail)
- Export progetto + sub-progetti come bundle JSON
- Hotkey ⌘1/⌘2 tra progetti
- "Agent debate" mode (più keeper paralleli + sintesi)

### P3
- Voce TTS premium (ElevenLabs IT)
- Memory engine con embedding
- Dave/Master auto-evoluzione

## Note operative
- **Costo LLM**: Gemini Flash è il default per overseer/auto + chat. Claude Sonnet 4.5 solo se DEEP è attivo (10x più caro). Vision: Gemini multimodale (incluso nel costo Flash).
- **Per ricaricare la chiave**: Profile → Universal Key → Add Balance
- **Connessione cross-device**: ogni device che può fare HTTP/WS verso `REACT_APP_BACKEND_URL` può parlare con BB-1. Per iPhone/Redmi: serve un piccolo client (es. Shortcut iOS che chiama `/api/agent/chat` o `/api/bb1/command`).
