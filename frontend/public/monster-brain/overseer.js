/* =====================================================
   SIM IS REAL · overseer.js
   Logica delle risposte dell'Overseer per progetto.
   Risposte SIMULATE (template-based). Sostituibili in futuro
   con un vero LLM (system prompt per ruolo).
   ===================================================== */

(function () {
  "use strict";

  function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function norm(s) {
    return (s || "")
      .toString()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  /**
   * Saluto iniziale quando il progetto viene creato.
   */
  function greet(project) {
    if (project.type === "sub") {
      return `Ciao, sono **${project.overseer}**, l'Overseer di *${project.name}*. ` +
             `Sono collegato al progetto principale **${project.parentName || "—"}**. ` +
             `Sono pronto a lavorare su questa derivata. Da dove partiamo?`;
    }
    return `Ciao, sono **${project.overseer}**, l'Overseer di *${project.name}*. ` +
           `Posso coordinare gli agenti (Keeper) e suggerirti un MACROSS. ` +
           `Prova: «agenti», «macross», «aiuto», oppure descrivimi cosa stai costruendo.`;
  }

  function helpMessage(project) {
    return `Comandi che capisco:
      <ul>
        <li><code>agenti</code> · mostra i Keeper attivi su questo progetto</li>
        <li><code>macross</code> · stato MACROSS corrente</li>
        <li><code>stato</code> · riepilogo completo</li>
        <li><code>consigliami keeper per [area]</code></li>
        <li><code>parallelo: [nome]</code> · proposta di sotto-progetto</li>
      </ul>
      Tip: <i>seleziona uno o più messaggi e clicca <b>«⊕ Crea progetto parallelo»</b></i>.`;
  }

  function statusMessage(project) {
    const kps = (project.keepers || []).map(id => {
      return `<span class="keeper-pill" style="color:var(--keeper-${id})">${id}</span>`;
    }).join(" ");
    return `Stato di <b>${project.name}</b>:
      <ul>
        <li>Overseer: <b>${project.overseer}</b></li>
        <li>Tipo: <b>${project.type === "sub" ? "sotto-progetto" : "principale"}</b>
            ${project.parentName ? `· linked → <b>${project.parentName}</b>` : ""}</li>
        <li>Messaggi: <b>${(project.messages || []).length}</b></li>
        <li>Keeper attivi: ${kps || "<i>nessuno</i>"}</li>
        <li>MACROSS: <code class="macross-code">${project.macrossCode || "MACROSS-NULL"}</code>
            · Potenza <b>${project.power || 0}</b></li>
      </ul>`;
  }

  function agentsMessage(project) {
    const keepers = window.SIM_DATA && window.SIM_DATA.keepers || {};
    const ids = (project.keepers && project.keepers.length) ? project.keepers : ["A","O"];
    const rows = ids.map(id => {
      const k = keepers[id];
      if (!k) return `<li><b>${id}</b> · sconosciuto</li>`;
      return `<li><span class="keeper-pill" style="color:var(--keeper-${id})">${k.name} <em style="opacity:.6;font-style:normal;margin-left:4px">${id}</em></span> — ${k.role}</li>`;
    }).join("");
    return `Agenti al lavoro su <b>${project.name}</b>:<ul>${rows}</ul>
      <span style="color:var(--muted);font-size:11px">Apri il pannello MACROSS per dettagli (◇ MACROSS → apri ↗)</span>`;
  }

  function macrossMessage(project) {
    const code = project.macrossCode || "MACROSS-NULL";
    const ids = code.split("-")[2] ? code.split("-")[2].split("") : [];
    const keepers = window.SIM_DATA && window.SIM_DATA.keepers || {};
    const pills = ids.map(id => {
      const k = keepers[id];
      if (!k) return id;
      return `<span class="keeper-pill" style="color:var(--keeper-${id})">${k.name}</span>`;
    }).join(" ");
    return `MACROSS corrente di <b>${project.name}</b>: <code class="macross-code">${code}</code><br>
      Composizione: ${pills}<br>
      Potenza: <b>${project.power || 0}</b> · Modulo X: <b>${(project.power || 0) < 70 ? "ON ⚠" : "OFF"}</b>`;
  }

  function suggestKeepersMessage(rest, project) {
    const sugg = window.SIM_DATA && window.SIM_DATA.suggerimenti || {};
    const macroAreas = (sugg.macroAreas || []);
    const aff = sugg.macroKeeperAffinity || {};
    const keepers = window.SIM_DATA && window.SIM_DATA.keepers || {};

    const n = norm(rest);
    const macro = macroAreas.find(m => n.includes(norm(m))) || macroAreas[0];
    const list = Object.entries(aff[macro] || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    const rows = list.map(([id, score]) => {
      const k = keepers[id];
      return `<li><span class="keeper-pill" style="color:var(--keeper-${id})">${k ? k.name : id} <em style="opacity:.6;font-style:normal;margin-left:4px">${id}</em></span>
        <span style="color:var(--muted);font-size:11px">affinità ${Math.round(score * 100)}%</span></li>`;
    }).join("");

    return `Per <b>${macro}</b> consiglio:<ul>${rows}</ul>
      <span style="color:var(--muted);font-size:11px">Apri il pannello MACROSS per applicarli automaticamente.</span>`;
  }

  function parallelHint(rest, project) {
    const name = (rest || "").trim() || "Nuovo modulo";
    return `Buona idea: <b>${name}</b> potrebbe diventare un progetto parallelo.<br>
      <i>Seleziona uno o più messaggi rilevanti qui in chat, poi clicca</i>
      <b>«⊕ Crea progetto parallelo da selezione»</b> sotto.`;
  }

  /**
   * Risposta generica: l'Overseer "ragiona" sul progetto.
   * Mescola tono tecnico + suggerimenti contestuali.
   */
  function genericResponse(text, project) {
    const intros = [
      `Ricevuto. Su *${project.name}*:`,
      `Annotato. Per ${project.name}:`,
      `Lavoro sull'idea. Per ${project.name}:`,
      `Ok, prendo in carico. Su ${project.name}:`
    ];
    const followups = [
      `vuoi che chieda al MACROSS un'analisi più approfondita?`,
      `posso suggerirti una composizione di Keeper più adatta — chiedimi <code>agenti</code>.`,
      `se questa idea cresce, fanne un <b>progetto parallelo</b>: seleziona i messaggi e clicca «⊕ Crea progetto parallelo».`,
      `posso strutturare la prossima fase in punti operativi se mi dici l'obiettivo prioritario.`,
      `cosa vuoi che porti avanti per primo: progettazione, ricerca, prototipo, comunicazione?`
    ];
    const acks = [
      `«${text.slice(0, 80)}${text.length > 80 ? "…" : ""}»`,
      `ho letto la tua richiesta`,
      `ti sto leggendo`
    ];
    return `${rand(intros)} ${rand(acks)} → ${rand(followups)}`;
  }

  /**
   * Router principale.
   * Riceve testo utente + project (oggetto) e ritorna una stringa HTML.
   */
  function reply(text, project) {
    const t = norm(text);
    if (!t) return "…";

    if (/^(aiuto|help|\?|comandi)$/.test(t)) return helpMessage(project);
    if (/^(stato|status)\b/.test(t)) return statusMessage(project);
    if (/^(agenti|keeper|agents)\b/.test(t)) return agentsMessage(project);
    if (/^macross\b/.test(t)) return macrossMessage(project);

    let m;
    if ((m = t.match(/^(?:consigliami|suggerisci|proponi|dammi)\s+keeper(?:\s+per)?\s+(.+)$/))
        || (m = t.match(/^keeper\s+(?:per\s+)?(.+)$/))) {
      return suggestKeepersMessage(m[1], project);
    }

    if ((m = t.match(/^parallelo\s*:?\s*(.+)$/))) {
      return parallelHint(m[1], project);
    }

    // fallback
    return genericResponse(text, project);
  }

  window.Overseer = { reply, greet, helpMessage, statusMessage, agentsMessage, macrossMessage };
})();
