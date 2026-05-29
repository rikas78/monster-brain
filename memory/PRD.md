# SIM IS REAL · Multi-Agent Workspace

## Problem statement (originale, in italiano)
Sistema AI multi-agente chiamato "SIM IS REAL".
Workspace dove l'utente lavora su PROGETTI (es. "Barca") e può staccare
SOTTO-PROGETTI paralleli (es. "Elica") che vivono in finestre separate ma collegate.

Requisiti chiave:
- Chat protagonista (lo spazio creativo deve essere il più grande)
- Quadrante MACROSS richiamabile on-demand (popout/dock card), NON al centro
- Bottone "⊕ Crea progetto parallelo da selezione"
- Finestre flottanti draggable/resizable/minimizzabili con controlli min/max/close + "invia al main"
- Lista sotto-progetti laterale + nel right-dock
- Awareness costante su quale Overseer sta parlando (5 segnali ridondanti)
- Stile pulito, tecnico, leggibile, gerarchia chiara, multi-finestra senza caos

## Stack & deployment
- **Vanilla HTML/CSS/JS** in `/app/frontend/public/monster-brain/`
- Persistenza in `localStorage` (key `sim-is-real-state-v1`)
- Preview tramite shell React (iframe a tutto schermo)
- ZIP scaricabile da `/monster-brain.zip` per uso locale su iMac

## File del progetto
```
monster-brain/
├── index.html              # nuova struttura SIM IS REAL (topbar/workspace/taskbar)
├── style.css               # tema dark+light, finestre flottanti, modals, dim
├── app.js                  # orchestratore: state, projects, windows, render
├── overseer.js             # logica risposte per progetto (template, simulate)
├── macross.js              # widget quadrante MACROSS montabile in popout
├── archivista.js           # shim retrocompatibilità (delega a Overseer)
├── keepers.json            # 7 Keeper (A,O,S,W,G,C,E)
├── macross.json            # codici MACROSS preimpostati per macro/sub
├── suggerimenti.json       # subAreas + macroKeeperAffinity
├── createChatFolder.js     # script Node locale (basePath INVARIATO)
└── README_SUPER_PROMPT.txt # mantenuto come riferimento storico
```

## What's been implemented (29 Jan 2026)

### Iterazione 1 — Monster Brain (Quadrante Keeper/Macross)
- [x] Quadrante con poligono potenze reali, animazioni ease-out, sotto-aree
- [x] Sistema suggerimento Keeper (glow/opacità), MACROSS dinamico, Modulo X
- [x] Archivista chat con parser italiano, popout draggable+resizable
- [x] Dark/light mode, theme persistito
- [x] Tutti i nomi funzioni/variabili originali preservati

### Iterazione 2 — Riequilibrio (chat più importante)
- [x] Layout 240/1fr/440px: chat enorme, MACROSS più compatto
- [x] Font/padding chat aumentati (13.5px, 10×14)

### Iterazione 3 — SIM IS REAL (architettura multi-progetto, REWRITE)
- [x] **State manager**: projects (main/sub), windows, activeProject, persistenza localStorage
- [x] **Topbar**: SIM IS REAL brand + project pill (dot+nome+▾) + breadcrumb + theme
- [x] **Project switcher menu** (cliccando la pill)
- [x] **Left rail**: PROJECTS (main) + SOTTO-PROGETTI (sub del main attivo) + LIBRARY
- [x] **Main chat (HUGE)**: ribbon Overseer (avatar+nome+status), bubble user/overseer/system,
      avatars colorati, accent bar sinistro del colore-progetto
- [x] **Selezione messaggi multi**: click su bubble → toggle, checkbox visibile su hover
- [x] **Selection bar**: appare quando >=1 msg selezionato, con conteggio e CTA
- [x] **Bottone "⊕ Crea progetto parallelo da selezione"** funzionante
- [x] **Modal "Nuovo progetto parallelo"**: nome, color picker (7 colori), nome Overseer,
      summary "N messaggi importati da X"
- [x] **Modal "Nuovo progetto"** (root)
- [x] **Right dock cards**: MACROSS mini (code/potenza/bar/modX) + AGENTS chips + SOTTO-PROGETTI list + ARTEFATTI
- [x] **Floating Window Manager**:
  - Drag (header) + Resize (handle bottom-right)
  - Minimize → va in taskbar
  - Maximize ↔ restore
  - Close
  - Click su finestra → porta in cima (z-order)
  - Finestre non focused: `filter:brightness(.78)` + `opacity:.92` (dim)
- [x] **Sub-project window**: chat completa con Overseer dedicato, badge "↗ linked: <parent>",
      bottone "↩" per inviare al main, header colorato del progetto
- [x] **MACROSS window**: popout con il quadrante completo (riusa la logica originale)
- [x] **Taskbar in basso**: chip per ogni finestra (anche minimizzata), click = toggle focus/minimize
- [x] **Awareness Overseer (5 segnali)**:
  1. Colore di accento (project color) in topbar pill, chat ribbon, accent bar sinistro, bubble user, sidebar item attivo
  2. Avatar lettera iniziale colorato in ogni messaggio
  3. Nome esplicito "OVERSEER · BARCA" sempre visibile
  4. Placeholder input "Scrivi al Overseer BARCA…"
  5. Breadcrumb "Workspace · Barca" + status "Marina · principale"
- [x] **Dim finestre non focused** per ridurre confusione visiva
- [x] **Import messaggi**: i msg selezionati vengono copiati nel sub-project con badge "⤴ importato da Barca"
- [x] **Send to main**: dal sub-project, click "↩" → manda l'ultimo msg Overseer al parent come system+overseer
- [x] **Tutti i `data-testid`** sugli elementi interattivi

## Architettura tecnica

### State shape
```js
state = {
  activeProjectId: "barca",
  projects: {
    [id]: {
      id, name, color, overseer, icon,
      type: "main"|"sub",
      parentId, parentName,
      keepers: ["A","O"], macrossCode, power,
      messages: [{id, role:"user"|"overseer"|"system", text, ts, importedFrom?}]
    }
  },
  windows: {
    [winId]: { id, type:"subproject"|"macross", projectId, x,y,w,h, minimized, focused, z }
  },
  zCounter: 10,
  selectedMessageIds: Set<id>,
}
```

### Render pipeline
`renderAll()` → applyActiveColor(CSS vars) + renderTopbar + renderLeftRail
              + renderRightDock + renderChat + renderTaskbar + renderWindows + saveState()

### Window Manager
- `enableDrag(el, handle, w)`: mousedown su handle (non sui pulsanti), updates `w.x/w.y`
- `enableResize(el, handle, w)`: mousedown sul gripper bottom-right, updates `w.w/w.h`
- `focusWindow(id)`: setta `focused=true` solo per id, incrementa zCounter
- `minimize/maximize/close`: state mutation + re-render

### Overseer (simulato)
Router regex per comandi: `aiuto`, `stato`, `agenti`, `macross`, `consigliami keeper per X`,
`parallelo: X`. Fallback: risposta generica con echo + suggerimento contestuale.
Sostituibile in futuro con vero LLM (system prompt per ruolo).

## User personas
1. **Progettista** (es. ingegnere navale) che lavora sul progetto principale e ha bisogno
   di staccare moduli verticali (Elica, Interni, Motore) senza perdere il filo
2. **Creativo/designer** che usa il workspace come "tavolo di lavoro" tecnico con più
   thread paralleli
3. **PM/strategist** che coordina Overseer differenti per area di expertise

## Test status
Verificato a mano via screenshot Playwright (vedi `/tmp/sim_initial.png`, `/tmp/sim_parallel.png`):
- Boot iniziale: progetto "Barca" caricato con Overseer Marina, greeting message visibile
- Invio messaggi: utente + risposta Overseer simulata funzionanti
- Selezione messaggi: bubble cliccabili, checkbox visibili, selection bar appare
- Crea progetto parallelo: modal aperto, nome "Elica" inserito, color picker, conferma
  → sub-project creato → finestra popout verde aperta → sidebar e dock aggiornati
- Apertura MACROSS: popout con quadrante completo (label, polygon, slot, modulo X)
- Multi-finestra: 2 popout sovrapposte, focused vs unfocused (dim) chiaramente distinti
- Taskbar: 2 chip visibili (Elica + MACROSS) con dot colorato e ✕

## Backlog / future ideas (non bloccanti)
- P1: "Send to main" con dialog di selezione multipla dei messaggi (oggi prende l'ultimo)
- P1: hotkey ⌘1/⌘2 per saltare tra progetti
- P2: integrazione LLM vero (Claude/GPT/Gemini via Emergent LLM key) per Overseer per-ruolo
- P2: ricerca globale ⌘K nei progetti e messaggi
- P2: export progetto + sub-progetti come bundle JSON / cartella artefatti
- P2: drag-and-drop di un sub-project window verso il main per inviarne contenuto
- P3: rinomina/cancella progetto da sidebar (right-click)

## Next action items
1. Apri il preview, scrivi qualcosa al Overseer Marina (Barca)
2. Seleziona 1-2 messaggi cliccandoli, clicca "⊕ Crea progetto parallelo"
3. Crea "Elica" → vedi la finestra popout aprirsi, trascinala, ridimensionala, minimizzala
4. Clicca `apri ↗` accanto a MACROSS nel right-dock per aprire il quadrante popout
5. Prova "stato", "agenti", "macross" nella chat
6. Scarica lo ZIP dal bottone in basso a sinistra e provalo in locale
