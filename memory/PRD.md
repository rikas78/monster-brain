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

### Iterazione 5 (21 Jun 2026) — **Streaming + Memoria + Engine panels + Multi-select** ✅
- [x] **Streaming SSE** token-by-token: nuovo `POST /api/agent/chat/stream` (text/event-stream). Frontend `runner.stream(id, payload, onChunk)` legge ReadableStream e aggiorna in-place la bubble (`.cm-content`) con cursor `▍` pulsante che sparisce a fine stream.
- [x] **Memoria cross-sessione**: collection MongoDB `chat_history` persiste `{session_id, agent_id, role, content, project_name, ts}`; ogni chiamata `/api/agent/chat[/stream]` ricarica gli ultimi 30 turn via `_load_history` e li passa come `initial_messages` a `LlmChat`. Endpoint `DELETE /api/agent/session/{id}` per reset.
- [x] **Sessione stabile per progetto**: ogni `project.sessionId = "{id}-{ts}"` generato alla creazione, propagato a `_UIAdapter.setSession()` prima di ogni chat. Persiste in localStorage.
- [x] **Pannelli UI Engine** in finestra flottante con tab Memory/Logs/Tasks/Routing:
  - Memory: CRUD chiave-valore (set/delete/snapshot)
  - Logs: lista cronologica con severity badge (info/warn/error/success), bottone Clear, log automatici per `runtime-boot`, `overseer-route`, `macross-start`, `macross-done`
  - Tasks: aggiungi/completa/elimina con priorità low/med/high
  - Routing: 12 regole default (analytica, spark, orderly, growflow, empathos, calmmind, wildshift + 5 evoker), add/remove regole custom
  - Pulsanti nel right-dock: `open-memory`, `open-logs`, `open-tasks`, `open-routing`
- [x] **Send to main multi-select**: cliccando bubble in finestra sub-progetto si applica `.selected` su `.fw-bubble`; `sendToMain(winId)` invia tutti i messaggi selezionati al parent con badge "⤴ importato da X"; fallback all'ultimo Overseer se niente è selezionato.
- [x] **Click-to-select anche nel main chat**: `.cm-bubble.selectable.selected` + classe `.chat-msg.selected` con outline blu, per coerenza con sub-project (necessario per "Crea progetto parallelo").
- [x] emergentintegrations aggiornato a 0.2.0 (supporta `stream_message` e `initial_messages`)
- [x] Test 11/11 passati (vedi iteration_3.json)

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

## Test status (21 Jun 2026, iteration_3)
- Backend pytest: **13/13 OK** (5 nuovi memoria + 8 baseline)
- Frontend e2e Playwright (iframe): **tutti i flussi OK**
- Console JS: **0 errori**
- Bug fissati: memoria cross-sessione, click-to-select main chat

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
