/* =====================================================
   SIM IS REAL · macross.js
   Quadrante MACROSS reso come componente "richiamabile"
   (lo monta dentro una floating window on-demand).
   Mantiene la logica di app.js originale (potenze reali,
   poligono ease-out, slot keeper, modulo X).
   ===================================================== */

(function () {
  "use strict";

  const macroAreas = [
    "Strategia", "Analisi", "Documenti", "Supporto legale",
    "Organizzazione", "Innovazione", "Creatività", "Musica",
    "Video", "Presentazioni", "Marketing", "Comunicazione"
  ];

  const CX = 250, CY = 250;
  const POWER_R_MIN = 70, POWER_R_MAX = 200, LABEL_R = 232;

  function angleFor(i) {
    return ((-90 + i * (360 / macroAreas.length)) * Math.PI) / 180;
  }
  function slug(s) {
    return s.toLowerCase()
      .replace(/à|á/g, "a").replace(/è|é/g, "e")
      .replace(/ì|í/g, "i").replace(/ò|ó/g, "o")
      .replace(/ù|ú/g, "u").replace(/[^a-z0-9]+/g, "-");
  }
  function svgNS(tag) { return document.createElementNS("http://www.w3.org/2000/svg", tag); }
  function extractKeepersFromCode(code) {
    if (!code) return [];
    const p = code.split("-");
    return p.length < 3 ? [] : p[2].split("");
  }

  /**
   * Renderizza l'SVG completo del quadrante in `mount` (HTMLElement).
   * Restituisce un controller `{ update(project), destroy() }`.
   */
  function mount(mountEl, initialProject) {
    const data = window.SIM_DATA || {};
    const keepers = data.keepers || {};
    const macross = data.macross || {};
    const sugg = data.suggerimenti || {};

    mountEl.innerHTML = "";
    const svg = svgNS("svg");
    svg.setAttribute("viewBox", "-30 -10 560 540");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.style.width = "100%";
    svg.style.height = "100%";

    // defs (gradient/glow)
    const defs = svgNS("defs");
    defs.innerHTML = `
      <radialGradient id="centerGrad" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(11,17,32,0.95)" />
        <stop offset="100%" stop-color="rgba(2,4,12,0.95)" />
      </radialGradient>
      <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.4" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>`;
    svg.appendChild(defs);

    // rings
    [60, 110, 160, 200].forEach((r, i) => {
      const c = svgNS("circle");
      c.setAttribute("cx", CX); c.setAttribute("cy", CY); c.setAttribute("r", r);
      c.setAttribute("fill", "none");
      c.setAttribute("stroke", i === 3 ? "rgba(148,163,184,0.34)" : "rgba(148,163,184,0.18)");
      c.setAttribute("stroke-width", "1");
      svg.appendChild(c);
    });

    // spokes
    macroAreas.forEach((_, i) => {
      const a = angleFor(i);
      const line = svgNS("line");
      line.setAttribute("x1", CX + 60 * Math.cos(a));
      line.setAttribute("y1", CY + 60 * Math.sin(a));
      line.setAttribute("x2", CX + 200 * Math.cos(a));
      line.setAttribute("y2", CY + 200 * Math.sin(a));
      line.setAttribute("stroke", "rgba(148,163,184,0.18)");
      line.setAttribute("stroke-width", "1");
      line.setAttribute("stroke-dasharray", "2 4");
      svg.appendChild(line);
    });

    // power polygon
    const polygon = svgNS("polygon");
    polygon.setAttribute("points", "");
    polygon.setAttribute("fill", "rgba(58, 123, 255, 0.22)");
    polygon.setAttribute("stroke", "#6ea8ff");
    polygon.setAttribute("stroke-width", "1.8");
    polygon.setAttribute("stroke-linejoin", "round");
    polygon.style.transition = "all 700ms cubic-bezier(.22,1,.36,1)";
    polygon.setAttribute("filter", "url(#softGlow)");
    svg.appendChild(polygon);

    const verticesG = svgNS("g");
    svg.appendChild(verticesG);

    // macro labels
    const labelsG = svgNS("g");
    macroAreas.forEach((macro, i) => {
      const a = angleFor(i);
      const t = svgNS("text");
      t.setAttribute("x", CX + LABEL_R * Math.cos(a));
      t.setAttribute("y", CY + LABEL_R * Math.sin(a));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "middle");
      t.setAttribute("fill", "#cbd5e1");
      t.setAttribute("font-size", "11");
      t.setAttribute("font-family", "Space Grotesk, sans-serif");
      t.style.cursor = "pointer";
      t.textContent = macro;
      t.addEventListener("click", () => {
        controller.context = { macro, sub: null };
        controller.update(controller.project);
      });
      labelsG.appendChild(t);
    });
    svg.appendChild(labelsG);

    // center
    const center = svgNS("circle");
    center.setAttribute("cx", CX); center.setAttribute("cy", CY); center.setAttribute("r", 70);
    center.setAttribute("fill", "url(#centerGrad)");
    center.setAttribute("stroke", "#3a7bff");
    center.setAttribute("stroke-width", "1.5");
    svg.appendChild(center);

    const codeText = svgNS("text");
    codeText.setAttribute("x", CX); codeText.setAttribute("y", CY - 18);
    codeText.setAttribute("text-anchor", "middle");
    codeText.setAttribute("dominant-baseline", "middle");
    codeText.setAttribute("fill", "#f3f4f6");
    codeText.setAttribute("font-family", "JetBrains Mono, monospace");
    codeText.setAttribute("font-size", "11");
    codeText.setAttribute("font-weight", "600");
    svg.appendChild(codeText);

    const powerText = svgNS("text");
    powerText.setAttribute("x", CX); powerText.setAttribute("y", CY + 2);
    powerText.setAttribute("text-anchor", "middle");
    powerText.setAttribute("dominant-baseline", "middle");
    powerText.setAttribute("fill", "#94a3b8");
    powerText.setAttribute("font-family", "JetBrains Mono, monospace");
    powerText.setAttribute("font-size", "10");
    svg.appendChild(powerText);

    const modxText = svgNS("text");
    modxText.setAttribute("x", CX); modxText.setAttribute("y", CY + 20);
    modxText.setAttribute("text-anchor", "middle");
    modxText.setAttribute("dominant-baseline", "middle");
    modxText.setAttribute("fill", "#94a3b8");
    modxText.setAttribute("font-family", "JetBrains Mono, monospace");
    modxText.setAttribute("font-size", "10");
    svg.appendChild(modxText);

    // slot circles (diagonal)
    const slotsG = svgNS("g");
    const slotsPos = [[208, 218], [292, 218], [208, 288], [292, 288]];
    const slots = slotsPos.map(([x, y]) => {
      const c = svgNS("circle");
      c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", 8);
      c.setAttribute("fill", "#111827");
      c.setAttribute("stroke", "#64748b");
      c.setAttribute("stroke-width", "1");
      slotsG.appendChild(c);
      return c;
    });
    svg.appendChild(slotsG);

    // module X warning
    const mxG = svgNS("g");
    const mxTri = svgNS("polygon");
    mxTri.setAttribute("points", "250,118 238,140 262,140");
    mxTri.setAttribute("fill", "#ffd93a");
    mxTri.setAttribute("stroke", "#3afff5");
    mxTri.setAttribute("stroke-width", "1.4");
    mxTri.style.filter = "drop-shadow(0 0 8px #3afff5) drop-shadow(0 0 14px #3afff5)";
    mxG.appendChild(mxTri);
    const mxBang = svgNS("text");
    mxBang.setAttribute("x", 250); mxBang.setAttribute("y", 135);
    mxBang.setAttribute("text-anchor", "middle");
    mxBang.setAttribute("dominant-baseline", "middle");
    mxBang.setAttribute("fill", "#1a1300");
    mxBang.setAttribute("font-size", "11");
    mxBang.setAttribute("font-weight", "800");
    mxBang.setAttribute("font-family", "JetBrains Mono, monospace");
    mxBang.textContent = "!";
    mxG.appendChild(mxBang);
    mxG.style.display = "none";
    svg.appendChild(mxG);

    mountEl.appendChild(svg);

    // Footer below SVG
    const footer = document.createElement("div");
    footer.style.cssText = "display:flex;gap:12px;padding:8px 12px;margin-top:8px;border:1px solid var(--panel-border-soft);border-radius:8px;background:rgba(11,17,32,0.6);font-family:'JetBrains Mono',monospace;font-size:10px;color:#94a3b8;";
    footer.innerHTML = `
      <div>SELEZIONATI <b style="color:#f3f4f6">${(initialProject.keepers || []).length} / 4</b></div>
      <div style="flex:1">POTENZA
        <div style="height:6px;background:#0b1120;border-radius:999px;overflow:hidden;margin-top:4px">
          <div id="mx-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#3a7bff,#3afff5);transition:width 500ms"></div>
        </div>
      </div>
      <div>MODULO X <b id="mx-state" style="color:#f3f4f6">OFF</b></div>`;
    mountEl.appendChild(footer);

    function macroPotentialValue(macro, keeperIds) {
      if (!keeperIds || !keeperIds.length) return 0;
      const aff = (sugg.macroKeeperAffinity || {})[macro] || {};
      let acc = 0, count = 0;
      keeperIds.forEach((id) => {
        const k = keepers[id];
        if (!k) return;
        const a = aff[id] != null ? aff[id] : 0.4;
        acc += (k.power || 80) * a;
        count++;
      });
      return count === 0 ? 0 : Math.round(Math.max(0, Math.min(100, acc / count)));
    }

    const controller = {
      project: initialProject,
      context: { macro: null, sub: null },
      update(project) {
        controller.project = project;
        const ids = project.keepers || [];
        const code = project.macrossCode || "MACROSS-NULL";
        const power = project.power || 0;

        codeText.textContent = code;
        powerText.textContent = `Potenza: ${power}`;
        modxText.textContent = `Modulo X: ${power < 70 && ids.length ? "ON" : "OFF"}`;

        // polygon points
        const points = [], peaks = [];
        macroAreas.forEach((macro, i) => {
          const a = angleFor(i);
          const v = macroPotentialValue(macro, ids);
          peaks.push(v);
          const r = POWER_R_MIN + (v / 100) * (POWER_R_MAX - POWER_R_MIN);
          points.push(`${(CX + r * Math.cos(a)).toFixed(2)},${(CY + r * Math.sin(a)).toFixed(2)}`);
        });
        polygon.setAttribute("points", points.join(" "));

        // vertices
        verticesG.innerHTML = "";
        const max = Math.max(...peaks, 1);
        macroAreas.forEach((_, i) => {
          const a = angleFor(i);
          const v = peaks[i];
          const r = POWER_R_MIN + (v / 100) * (POWER_R_MAX - POWER_R_MIN);
          const c = svgNS("circle");
          c.setAttribute("cx", (CX + r * Math.cos(a)).toFixed(2));
          c.setAttribute("cy", (CY + r * Math.sin(a)).toFixed(2));
          c.setAttribute("r", v === max ? 4 : 2.4);
          c.setAttribute("fill", "#6ea8ff");
          verticesG.appendChild(c);
        });

        // slots
        slots.forEach((slot, i) => {
          const id = ids[i];
          if (id && keepers[id]) {
            const color = getComputedStyle(document.documentElement)
              .getPropertyValue("--keeper-" + id).trim();
            slot.setAttribute("fill", color);
            slot.setAttribute("stroke", "#f3f4f6");
            slot.style.filter = `drop-shadow(0 0 6px ${color})`;
          } else {
            slot.setAttribute("fill", "#111827");
            slot.setAttribute("stroke", "#64748b");
            slot.style.filter = "";
          }
        });

        // module X
        mxG.style.display = (power < 70 && ids.length > 0) ? "" : "none";

        // footer
        const bar = mountEl.querySelector("#mx-bar");
        const state = mountEl.querySelector("#mx-state");
        if (bar) {
          bar.style.width = power + "%";
          bar.style.background = power < 70
            ? "linear-gradient(90deg,#ffd93a,#3afff5)"
            : "linear-gradient(90deg,#3a7bff,#3afff5)";
        }
        if (state) state.textContent = (power < 70 && ids.length) ? "ON" : "OFF";
        const selEl = footer.querySelector("div b");
        if (selEl) selEl.textContent = `${ids.length} / 4`;
      },
      destroy() { mountEl.innerHTML = ""; }
    };

    controller.update(initialProject);
    return controller;
  }

  /**
   * Calcola codice MACROSS dai keeper attivi.
   */
  function computeCode(ids) {
    if (!ids || !ids.length) return "MACROSS-NULL";
    return `MACROSS-${ids[0]}${ids.length}-${ids.join("")}`;
  }

  /**
   * Calcola la potenza (0-100) per la macro-area (default: prima disponibile).
   */
  function computePower(ids, macro) {
    const data = window.SIM_DATA || {};
    const keepers = data.keepers || {};
    const aff = ((data.suggerimenti || {}).macroKeeperAffinity || {})[macro] || {};
    if (!ids || !ids.length) return 0;
    let total = 0;
    ids.forEach((id) => {
      const k = keepers[id];
      if (!k) return;
      const a = aff[id] != null ? aff[id] : 0.5;
      total += (k.power || 80) * a;
    });
    let avg = total / ids.length;
    if (ids.length >= 2 && ids.length <= 3) avg += 3;
    return Math.max(0, Math.min(100, Math.round(avg)));
  }

  window.MacrossWidget = { mount, computeCode, computePower, macroAreas };
})();
