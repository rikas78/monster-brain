# SIM IS REAL · Monster Brain — Multi-Agent Workspace

## Problem statement (originale, in italiano)
Sistema AI multi-agente chiamato "SIM IS REAL". Workspace dove l'utente lavora su PROGETTI
(es. "Barca") e può staccare SOTTO-PROGETTI paralleli (es. "Elica") in finestre separate ma collegate.

Requisiti chiave:
- Chat protagonista (lo spazio creativo deve essere il più grande)
- Quadrante MACROSS richiamabile on-demand (popout/dock card), NON al centro
- Bottone "⊕ Crea progetto parallelo da selezione"
- Finestre flottanti draggable/resizable/minimizzabili con controlli min/max/close + "invia al main"
- Lista sotto-progetti laterale + nel right-dock
- Awareness costante su quale Overseer sta parlando (5 segnali ridondanti)
- Stile pulito, tecnico, leggibile, gerarchia chiara, multi-finestra senza caos
- L'utente vuole poter scaricare lo ZIP e usare l'app in locale su iMac (`python3 -m http.server`)
- **LLM vero** (non più mock) per Overseer + Keeper + Evoker, **costo contenuto**
- Microfono per dettare (it-IT), TTS per leggere risposte, upload file (testo/codice)
- Input per "compilare" un codice MACROSS-X-Y-Z e vedere la pipeline eseguita

## Stack & deployment
- **Vanilla HTML/CSS/JS** in `/app/frontend/public/monster-brain/`
- Persistenza in `localStorage` (key `sim-is-real-state-v1`)
- Preview tramite shell React (iframe a tutto schermo con `allow="microphone; autoplay"`)
- ZIP scaricabile da `/monster-brain.zip` per uso locale (fallback offline se backend non raggiungibile)
- **Backend FastAPI** (`/api/agent/chat`) usa Emergent LLM Key con `gemini-3-flash-preview` (basso costo)

## Architettura

```
/app/frontend/public/monster-brain/
├── index.html              # UI completa (topbar, left rail, chat, right dock, taskbar)
├── style.css               # Tema dark+light, finestre flottanti, mic/file/tts/macross styles
├── app.js                  # Orchestratore UI (state, projects, windows, render)
├── overseer.js             # (legacy) template per fallback offline
├── macross.js              # Widget quadrante MACROSS popout
├── archivista.js           # Shim retrocompatibilità
├── ui-enhancer.js          # Mic + TTS + Upload file + MACROSS compile (vanilla IIFE)
├── ui-adapter.js           # Espone `window._UIAdapter.{runOverseer,runKeeper,runMacross,setProject}`
├── bridge.js               # Bridge tra UIAdapter e runtime MB
├── bootstrap.js            # Runtime: Overseer router (IT+EN keywords), Macross executor, Mem/Log/Task/Route
├── bus2.js                 # Event bus minimale
├── agents/
│   ├── registry.js         # 7 Keepers + 5 Evokers + meta (overseer, nexa, arkay, macross, archivist)
│   └── runner.js           # AgentRunner → fetch /api/agent/chat (LLM reale) + fallback offline
├── keepers/                # Definizioni keeper
├── macross/                # (utility)
├── memory/ tasks/ logs/ routing/ overseer/   # Sub-engines
└── README_SUPER_PROMPT.txt # Riferimento originale

/app/backend/
├── server.py               # FastAPI + endpoint /api/agent/chat & /api/agent/health
├── agents_prompts.py       # System prompts (italiano) per ogni agente
└── .env                    # EMERGENT_LLM_KEY
```

## What's been implemented

### Iterazione 1-3 (precedenti, 29 Jan 2026)
- Quadrante Keeper/MACROSS, multi-finestra flottante, awareness Overseer, layout 240/1fr/440px
- Selezione messaggi + crea progetto parallelo, taskbar minimizzazione, modali

### Iterazione 4 (20 Jun 2026) — **LLM reale + UI enhancers** ✅
- [x] Backend endpoint `POST /api/agent/chat` con Gemini 3 Flash via Emergent LLM Key
- [x] 17 system prompt italiani (7 Keepers + 5 Evokers + 5 meta) in `agents_prompts.py`
- [x] `runner.js` ora chiama backend; fallback offline ai template se backend assente
- [x] Routing Overseer aggiornato con parole chiave IT (analizza, idea, ordina, migliora, empatia, semplifica, ribalta, cad, video, foto, audio, robot)
- [x] Microfono 🎤 (Web Speech API, it-IT) con stato `recording` (animazione pulse)
- [x] Upload file 📎 (txt/md/json/csv/codice) → invia content a Keeper Analytica
- [x] TTS toggle 🔇/🔊 che legge automaticamente le risposte Overseer (italiano)
- [x] Input MACROSS compile in right dock con esempio + hint codici (A/S/W/G/C/O/E)
- [x] Pipeline result panel con step-by-step output di ogni Keeper
- [x] Iframe React shell con `allow="microphone; autoplay"` per permessi browser
- [x] ZIP refresh-ato con tutti i nuovi file
- [x] Test backend (8/8 pytest) + frontend (e2e) tutti passati

## Backend API

### `GET /api/agent/health`
```json
{"status": "ok", "model": "gemini-3-flash-preview", "key_present": true}
```

### `POST /api/agent/chat`
Request:
```json
{"agent_id": "analytica", "message": "Analizza i dati", "session_id": "...", "project_name": "Barca"}
```
Response:
```json
{"agent_id": "analytica", "output": "📊 **Analytica**\n...", "session_id": "...", "ts": "2026-06-20T..."}
```

Tutti gli `agent_id` validi: `analytica`, `spark`, `wildshift`, `growflow`, `empathos`, `calmmind`, `orderly`, `evoker_cad`, `evoker_media`, `evoker_photo`, `evoker_audio`, `evoker_rover`, `overseer`, `nexa`, `arkay`, `macross`, `archivist`.

## Test status (20 Jun 2026)
- Backend pytest: **8/8 OK** (`/app/backend/tests/test_agent_chat.py`)
- Frontend e2e Playwright (iframe context): **tutti i flussi OK**
- Console JS: **0 errori**
- Tempi medi: chat ~4s, pipeline MACROSS 3 step ~17s

## Backlog / future (P1-P2)

### P1 (alto valore)
- Memoria persistente cross-sessione (oggi `session_id` random per chat) — usare un id per progetto
- Streaming token-by-token (oggi `send_message` non-stream → utente attende 4-8s di silenzio)
- "Send to main" con selezione multipla dei messaggi del sub-project
- Hotkey ⌘1/⌘2 per saltare tra progetti

### P2 (medio)
- Pannelli UI Memory / Logs / Tasks / Routing (i runtime engine esistono già lato JS)
- Ricerca globale ⌘K nei progetti e messaggi
- Export progetto + sub-progetti come bundle JSON / cartella artefatti
- Drag-and-drop di un sub-project window verso il main per inviare contenuto
- Rinomina/cancella progetto da sidebar (right-click)
- Voce TTS premium (es. ElevenLabs italiana) come opzione

### P3 (basso)
- Modalità "agent debate" (più keeper rispondono in parallelo, l'overseer sintetizza)
- Memory engine con embedding per richiamare contesti passati

## User personas
1. Progettista (ingegnere navale) → progetto principale + moduli verticali (Elica, Interni, Motore)
2. Creativo/designer → workspace come tavolo di lavoro multi-thread
3. PM/strategist → coordina Overseer per area di expertise

## Note operative
- Costo LLM: Gemini 3 Flash è ~10x più economico di Sonnet/Pro; ogni messaggio = 1 chiamata, ogni MACROSS = N chiamate (N=lunghezza pipeline)
- Se si vuole switchare modello, basta cambiare `.with_model(...)` in `server.py` agent_chat
- Per ricaricare la chiave: `Profile → Universal Key → Add Balance`
