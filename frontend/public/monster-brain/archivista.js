/* =====================================================
   Monster Brain · archivista.js
   Logica avanzata dell'Archivista:
   - suggerimenti Keeper per macro/sotto-area
   - codici MACROSS preimpostati
   - link artefatti (simulati)
   - parsing comandi base in italiano
   ===================================================== */

(function () {
  "use strict";

  /**
   * Normalizza accenti e case per matching robusto
   */
  function norm(s) {
    return (s || "")
      .toString()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s\/\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findMacroArea(input, ctx) {
    const n = norm(input);
    return (ctx.macroAreas || []).find(m => n === norm(m))
        || (ctx.macroAreas || []).find(m => n.includes(norm(m)))
        || null;
  }

  function findSubArea(input, macro, ctx) {
    const subs = ((ctx.suggerimenti && ctx.suggerimenti.subAreas) || {})[macro]
              || Object.keys((ctx.macross || {})[macro] || {});
    const n = norm(input);
    return subs.find(s => n === norm(s))
        || subs.find(s => n.includes(norm(s)))
        || null;
  }

  function extractKeepersFromCode(code) {
    if (!code) return [];
    const parts = code.split("-");
    if (parts.length < 3) return [];
    return parts[2].split("");
  }

  function keeperPill(k) {
    if (!k) return "";
    const color = `var(${k.colorVar})`;
    return `<span class="keeper-pill" style="color:${color}">${k.name} <em style="opacity:.6;font-style:normal;margin-left:4px">${k.id}</em></span>`;
  }

  function artifactLink(folder, label) {
    // Simulazione del link agli artefatti (gestiti localmente da createChatFolder.js)
    return `<a class="artifact-link" data-folder="${folder}" href="#" onclick="event.preventDefault();return false;">📁 ${label}</a>`;
  }

  /**
   * Calcola i Keeper consigliati ordinati per affinità per la macro-area.
   * Eventuale bonus se è nel codice MACROSS della sotto-area.
   */
  function suggestKeepersFor(macro, sub, ctx) {
    const affMap = (ctx.suggerimenti && ctx.suggerimenti.macroKeeperAffinity) || {};
    const aff = affMap[macro] || {};
    let entries = Object.entries(aff);
    if (sub) {
      const code = ((ctx.macross || {})[macro] || {})[sub];
      const inCode = extractKeepersFromCode(code);
      entries = entries.map(([k, v]) => [k, v + (inCode.includes(k) ? 0.25 : 0)]);
    }
    return entries
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ id: k, score: v }));
  }

  /**
   * Renderizza l'elenco Keeper consigliati con badge / affinità
   */
  function renderSuggestList(suggested, keepers) {
    const top = suggested.slice(0, 4);
    return `<ul>${top.map(s => {
      const k = keepers[s.id];
      const aff = Math.round(s.score * 100);
      return `<li>${keeperPill(k)} <span style="color:var(--muted);font-size:11px">affinità ${aff}%</span></li>`;
    }).join("")}</ul>`;
  }

  function handleHelp() {
    return {
      html: `Comandi che capisco:
        <ul>
          <li>«consigliami Keeper per <i>[macro-area]</i> / <i>[sotto-area]</i>»</li>
          <li>«mostra MACROSS per <i>[sotto-area]</i>»</li>
          <li>«apri artefatti di <i>[nome]</i>» (simulato)</li>
          <li>«stato» — riassume contesto e MACROSS corrente</li>
        </ul>
        Esempi: <code class="macross-code">consigliami Keeper per Creatività/Logo</code>, <code class="macross-code">mostra MACROSS per Funnel</code>`
    };
  }

  function handleStatus(ctx) {
    const cm = ctx.currentMacross;
    const cc = ctx.currentContext;
    const keepersStr = (cm.keepers || []).map(id => keeperPill(ctx.keepers[id])).join(" ");
    return {
      html: `Stato attuale:<br>
        <ul>
          <li>Macro-area: <b>${cc.macro || "—"}</b> · Sotto-area: <b>${cc.sub || "—"}</b></li>
          <li>MACROSS: <code class="macross-code">${cm.code}</code></li>
          <li>Potenza: <b>${cm.power}</b> · Modulo X: <b>${cm.moduleX ? "ON" : "OFF"}</b></li>
          <li>Keeper attivi: ${keepersStr || "<i>nessuno</i>"}</li>
        </ul>`
    };
  }

  /**
   * Comando: "consigliami Keeper per [macro] / [sub]"
   */
  function handleSuggest(rest, ctx) {
    // Tenta di trovare "macro/sub" o "macro sub" o solo "macro"
    let macro = null, sub = null;
    if (rest.includes("/")) {
      const [mPart, sPart] = rest.split("/").map(s => s.trim());
      macro = findMacroArea(mPart, ctx);
      if (macro) sub = findSubArea(sPart, macro, ctx);
    } else {
      macro = findMacroArea(rest, ctx);
      if (macro) {
        // tenta di pescare anche una sotto-area dal resto del testo
        const subs = ((ctx.suggerimenti && ctx.suggerimenti.subAreas) || {})[macro] || [];
        const found = subs.find(s => norm(rest).includes(norm(s)));
        if (found) sub = found;
      }
    }

    if (!macro) {
      return {
        html: `Non ho trovato la macro-area. Macro-aree disponibili: ${ctx.macroAreas.map(m => `<code class="macross-code">${m}</code>`).join(", ")}.`
      };
    }

    const suggested = suggestKeepersFor(macro, sub, ctx);
    const code = sub ? ((ctx.macross[macro] || {})[sub]) : null;
    const codeHtml = code ? `<br>MACROSS consigliato: <code class="macross-code">${code}</code>` : "";
    const folder = `${macro}${sub ? "_" + sub : ""}`.replace(/\s+/g, "_");

    return {
      html: `Per <b>${macro}${sub ? " / " + sub : ""}</b> ti consiglio:
        ${renderSuggestList(suggested, ctx.keepers)}
        ${codeHtml}
        <br>${artifactLink(folder, "Apri cartella artefatti")}`,
      applyContext: { macro, sub }
    };
  }

  /**
   * Comando: "mostra MACROSS per [sub]" (o "[macro]/[sub]")
   */
  function handleShowMacross(rest, ctx) {
    let macro = null, sub = null;

    if (rest.includes("/")) {
      const [mPart, sPart] = rest.split("/").map(s => s.trim());
      macro = findMacroArea(mPart, ctx);
      if (macro) sub = findSubArea(sPart, macro, ctx);
    } else {
      // Cerca prima una sotto-area in tutte le macro
      const all = ctx.macross || {};
      for (const m of Object.keys(all)) {
        const found = findSubArea(rest, m, ctx);
        if (found) { macro = m; sub = found; break; }
      }
      if (!macro) macro = findMacroArea(rest, ctx);
    }

    if (!macro) {
      return { html: `Specifica la sotto-area. Esempio: <code class="macross-code">mostra MACROSS per Funnel</code>` };
    }

    if (!sub) {
      const subs = ((ctx.suggerimenti && ctx.suggerimenti.subAreas) || {})[macro] || [];
      return { html: `Sotto-aree di <b>${macro}</b>: ${subs.map(s => `<code class="macross-code">${s}</code>`).join(", ")}.` };
    }

    const code = (ctx.macross[macro] || {})[sub];
    if (!code) return { html: `Nessun MACROSS preimpostato per <b>${macro}/${sub}</b>.` };
    const ids = extractKeepersFromCode(code);
    const pills = ids.map(id => keeperPill(ctx.keepers[id])).join(" ");
    const folder = `${macro}_${sub}`.replace(/\s+/g, "_");
    return {
      html: `MACROSS consigliato per <b>${macro} / ${sub}</b>: <code class="macross-code">${code}</code>
        <br>Keeper: ${pills}
        <br>${artifactLink(folder, "Apri cartella artefatti")}`,
      applyContext: { macro, sub }
    };
  }

  /**
   * Comando: "apri artefatti di [nome]"
   */
  function handleOpenArtifacts(rest) {
    const name = rest.trim() || "chat_corrente";
    const folder = name.replace(/\s+/g, "_");
    return {
      html: `Cartella artefatti (simulata): ${artifactLink(folder, folder)}
        <br><span style="color:var(--muted);font-size:11px">In locale viene creata da <code class="macross-code">createChatFolder.js</code></span>`
    };
  }

  /**
   * Router principale
   */
  function handle(text, ctx) {
    const t = norm(text);

    if (!t) return { html: "…" };

    if (/^(aiuto|help|\?)$/.test(t)) return handleHelp();
    if (/^(stato|status)\b/.test(t)) return handleStatus(ctx);

    // "consigliami keeper per X" / "suggerisci keeper X" / "keeper per X"
    let m;
    if ((m = t.match(/^(?:consigliami|suggerisci|proponi|dammi)\s+keeper\s+(?:per\s+)?(.+)$/))
        || (m = t.match(/^keeper\s+(?:per\s+)?(.+)$/))) {
      return handleSuggest(m[1], ctx);
    }

    // "mostra macross per X" / "macross per X" / "che macross per X"
    if ((m = t.match(/^(?:mostra|dimmi|che)?\s*macross\s+(?:per\s+)?(.+)$/))) {
      return handleShowMacross(m[1], ctx);
    }

    // "apri artefatti di X" / "artefatti X"
    if ((m = t.match(/^(?:apri\s+)?artefatti(?:\s+di)?\s*(.*)$/))) {
      return handleOpenArtifacts(m[1] || "");
    }

    // Fallback: tenta di trovare una macro-area nel testo
    const macro = findMacroArea(t, ctx);
    if (macro) {
      // Riusa handleSuggest
      return handleSuggest(t, ctx);
    }

    return {
      html: `Non ho capito. Prova: «consigliami Keeper per Creatività/Logo» o «aiuto».`
    };
  }

  // Espone API pubblica
  window.Archivista = { handle };
})();
