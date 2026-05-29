Titolo:
"Amplifica e rifinisci Monster Brain - Quadrante Keeper/Macross + Archivista"

Contesto:
Ti fornisco un progetto base in HTML/CSS/JS con file:
- index.html
- style.css
- app.js
- archivista.js
- keepers.json
- macross.json
- suggerimenti.json
- createChatFolder.js

Il progetto rappresenta:
- un quadrante circolare con macro-aree e sotto-aree
- un centro MACROSS con Keeper
- una barra laterale per selezionare i Keeper
- un pannello Archivista (chat) riducibile
- uno script Node per creare cartelle artefatti sul filesystem locale

Istruzioni IMPORTANTI:
- NON cambiare la struttura generale dei file.
- NON cambiare i nomi delle funzioni esistenti.
- NON cambiare i nomi delle variabili principali.
- NON cambiare la posizione logica delle macro-aree.
- Puoi AGGIUNGERE codice, NON stravolgere quello esistente.

Obiettivi:

1) Quadrante
- Migliora il rendering del quadrante.
- Trasforma il poligono radiale in un grafico che usa potenze reali per macro-aree.
- Aggiungi animazioni fluide (ease-out) quando cambia il MACROSS.
- Aggiungi highlight delle macro-aree e sotto-aree quando l'utente interagisce.
- Aggiungi un sistema di suggerimento visivo dei Keeper (glow per consigliati, opacità per neutri).

2) Keeper
- Usa keepers.json per colorare correttamente i Keeper.
- Implementa una logica di suggerimento: in base alla macro-area/sotto-area selezionata, evidenzia i Keeper consigliati.
- Non bloccare mai la selezione di Keeper non consigliati (devono essere sempre selezionabili).

3) MACROSS
- Usa macross.json per proporre MACROSS preimpostati per ogni sotto-area.
- Quando l'utente seleziona una sotto-area, mostra il MACROSS consigliato nel centro.
- Calcola una potenza indicativa (0–100) in base ai Keeper coinvolti (puoi definire tu una logica semplice).
- Se la potenza è < 70, consiglia il Modulo X (mostra triangolo giallo e glow ciano).

4) Archivista (chat)
- Migliora la UI della chat Archivista.
- Mantieni la possibilità di ridurre il pannello (classe .archivista-collapsed).
- Implementa una logica base di risposta:
  - Se l'utente chiede "consigliami Keeper per [macro-area/sotto-area]", rispondi usando macross.json e keepers.json.
  - Se l'utente chiede "mostra MACROSS per [sotto-area]", rispondi con il codice MACROSS.
- Prepara i punti di integrazione per collegare la chat agli artefatti (non serve implementare il filesystem, basta simulare link).

5) UX Archivista
- Rendi il pannello Archivista ridimensionabile e, se possibile, trasformabile in overlay flottante (popout).
- Mantieni il pannello fuori dallo spazio di lavoro principale (non deve coprire il quadrante).

6) Stile
- Mantieni stile hi-tech, pulito, minimal.
- Usa glow leggeri, linee sottili, font leggibili.
- Crea una dark mode coerente (già presente) e, se vuoi, una light mode alternativa.

7) createChatFolder.js
- NON modificare il percorso base.
- Puoi solo commentare e documentare meglio il file.
- Non serve integrare direttamente nel front-end (verrà usato in locale su Node).

Output atteso:
- Codice migliorato in tutti i file.
- Nessun cambio distruttivo alla struttura.
- UI più rifinita, animata, leggibile.
- Logica di suggerimento Keeper e MACROSS funzionante.
- Archivista minimamente utile per suggerimenti e spiegazioni.

Ricorda:
Questo progetto verrà poi eseguito in LOCALE su iMac, non come servizio remoto.
Non inserire dipendenze server-side complesse.
Non usare backend esterni.
Tutto deve rimanere front-end + uno script Node separato (createChatFolder.js).
