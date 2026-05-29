# Monster Brain · Quadrante Keeper / Macross + Archivista

## Problem statement (originale, in italiano)
"Usa il contenuto del file `README_SUPER_PROMPT.txt` incluso nello ZIP e applicalo a tutto il progetto.
Amplifica, rifinisci e completa il sistema seguendo le istruzioni."

Il README_SUPER_PROMPT.txt (incluso nello ZIP `Archivio.zip`) richiede di amplificare/rifinire un progetto
front-end vanilla (HTML/CSS/JS + un piccolo script Node) chiamato Monster Brain, fatto di:
- un quadrante circolare con 12 macro-aree e sotto-aree
- un centro MACROSS (combinazione di Keeper)
- una sidebar Keeper
- un pannello Archivista (chat) riducibile + popout
- uno script Node `createChatFolder.js` per artefatti

Vincoli stretti del README:
- NON cambiare struttura/file/nomi funzione/variabili principali
- Aggiungere codice, non stravolgere quello esistente
- Eseguibile in LOCALE su iMac
- Nessuna dipendenza server-side, nessun backend esterno
- Tutto front-end + script Node separato

## Stack & deployment
- **Vanilla HTML/CSS/JS** servito staticamente da `/app/frontend/public/monster-brain/`
- **React shell** (`/app/frontend/src/App.js`) mostra l'app dentro un iframe a tutto schermo
  per la preview Emergent, e fornisce un bottone "SCARICA ZIP"
- **ZIP completo** scaricabile da `/monster-brain.zip` (preview-rooted)
- Nessuna dipendenza Node nuova installata. Il backend FastAPI/Mongo resta intatto ma inutilizzato.

## File del progetto Monster Brain (cartella scaricabile)
```
monster-brain/
├── index.html              # struttura HTML estesa, SVG con defs/glow, footer, light/dark
├── style.css               # tema dark + light (CSS variables), animazioni ease-out, glow
├── app.js                  # quadrante, keeper, macross, slot, modulo X, theme toggle
├── archivista.js           # parser/router comandi italiani della chat
├── keepers.json            # 7 Keeper (A,O,S,W,G,C,E) con name/color/role/traits/power
├── macross.json            # codici MACROSS preimpostati per TUTTE le 12 macro-aree x sotto-aree
├── suggerimenti.json       # subAreas + macroKeeperAffinity (matrice 12x7)
├── createChatFolder.js     # script Node locale, documentato, basePath INVARIATO
└── README_SUPER_PROMPT.txt # mantenuto integralmente come riferimento
```

## What's been implemented (29 Jan 2026)
- [x] Quadrante: poligono radiale che usa potenze REALI per ogni macro-area (mix keeper×affinità)
- [x] Animazioni ease-out fluide sul polygon (cubic-bezier 700ms), su vertici, su Modulo X
- [x] Hover/active highlight su macro-aree (settori cliccabili + label) e sotto-aree
- [x] Sistema suggerimento Keeper: glow + bordo accent per consigliati, opacità 0.62 per neutri
- [x] Keeper non consigliati restano SEMPRE selezionabili (vincolo README rispettato)
- [x] Codice MACROSS derivato dai Keeper attivi (es. `MACROSS-S2-SW`, `MACROSS-E3-EWO`)
- [x] Potenza 0–100 calcolata da power keeper × affinità macro × bonus mix
- [x] Modulo X attivato se potenza<70: triangolo giallo + glow ciano + barra footer
- [x] Sotto-aree per tutte le 12 macro (estese in `suggerimenti.json` + `macross.json`)
- [x] MACROSS suggerito dalla sotto-area: caricato al click, slot Keeper auto-popolati
- [x] Archivista: chat con UI rifinita (bubble user/archivista/system, pillole keeper, glow)
- [x] Archivista logica comandi:
  - "consigliami Keeper per [macro]/[sub]" → top 4 keeper con affinità %
  - "mostra MACROSS per [sub]" → codice + keeper pills + link artefatti
  - "apri artefatti di [nome]" → link simulato (no FS)
  - "stato" → riepilogo contesto/macross/keeper
  - "aiuto" → help
- [x] Archivista: collassabile (.archivista-collapsed), POPOUT flottante (draggable header + resize handle)
- [x] Quick-chips Archivista (Consigliami Keeper / Mostra MACROSS / Aiuto)
- [x] Topbar: contesto live (macro/sub), brand pulsante, toggle tema
- [x] Tema **dark** (default) + **light** alternativa, persistito in localStorage
- [x] `createChatFolder.js` documentato JSDoc, basePath invariato, esportabile + CLI
- [x] Tutti i nomi funzioni/variabili originali preservati (macroAreas, currentMacross,
      keepersConfig, macrossConfig, loadConfigs, renderKeeperSidebar, toggleKeeper,
      highlightSelectedKeepers, updateMacross, updatePolygon, activateModuleX,
      setupArchivistaUI, addArchivistaMessage, handleArchivistaQuery)
- [x] `data-testid` su tutti gli elementi interattivi (sidebar, sezioni, sub-aree,
      keeper, chat, popout, toggle, send, footer, sectors, labels)
- [x] ZIP scaricabile dal preview (`/monster-brain.zip`)

## Architettura tecnica
- **Quadrante SVG**: viewBox `-30 -10 560 520`, defs con `radialGradient` e filtri glow,
  poligono con `transition: points 700ms cubic-bezier(.22,1,.36,1)` per animazione fluida
- **Sectors**: path "anello settore" calcolati con `sectorPath()` (arco esterno/interno),
  cliccabili e con hover state
- **Slots**: posizionati in diagonale (208/292, 218/288) per non sovrapporsi al testo MACROSS
- **Tema**: variabili CSS root scopate via `[data-theme="dark"]` / `[data-theme="light"]`,
  toggle via `localStorage.mb-theme`
- **Archivista**: file separato `archivista.js` che espone `window.Archivista.handle(text, ctx)`.
  Parser regex tollerante (accenti normalizzati, fuzzy match macro/sub)

## User personas
1. **Designer/Strategist** in locale su iMac che usa Monster Brain come "quadrante mentale"
   per scegliere quale combinazione di Keeper (archetipi cognitivi) usare in base al task.
2. **Power user creativo** che si affida ai MACROSS preimpostati e all'Archivista per
   ottenere suggerimenti rapidi senza pensare alla logica dei Keeper.

## Test status
- Verificato a mano via screenshot Playwright (vedi `/tmp/mb_initial.png`,
  `/tmp/mb_interact.png`, `/tmp/mb_lightmodx.png`):
  - Render iniziale: OK (12 macro-aree, 7 keeper, polygon, footer)
  - Interazione: click macro-area → highlight + sotto-aree → click sub → MACROSS suggerito
    si carica con keeper auto-selezionati e potenza ricalcolata → OK
  - Archivista: "consigliami Keeper per Creatività/Logo" → risposta corretta con affinità
    e link artefatti → OK
  - Modulo X: con keepers E+W su macro Analisi → power 20 < 70 → triangolo+glow visibili → OK
  - Light theme: contrasti corretti, niente dark-on-dark o light-on-light → OK

## Backlog / future ideas (non bloccanti)
- P2: drag-and-drop dei Keeper dalla sidebar agli slot centrali
- P2: salvare/caricare MACROSS preferiti in localStorage
- P2: esportare MACROSS + contesto come immagine PNG / link condivisibile
- P2: integrazione reale con `createChatFolder.js` via piccolo bridge Node opzionale

## Next action items
1. Aprire il preview e provare cliccando sulle macro-aree del quadrante
2. Provare l'Archivista (chip "Consigliami Keeper", "Mostra MACROSS")
3. Scaricare lo ZIP dal bottone in basso a sinistra ed eseguirlo in locale su iMac
   (basta aprire `index.html`, oppure `python3 -m http.server` nella cartella)
