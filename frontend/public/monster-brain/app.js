/* =====================================================
   Monster Brain · app.js
   Logica del quadrante, Keeper, MACROSS, Archivista
   ATTENZIONE: i nomi delle funzioni e variabili principali
   sono mantenuti (vedi README_SUPER_PROMPT.txt)
   ===================================================== */

// Stato base
const macroAreas = [
  "Strategia",
  "Analisi",
  "Documenti",
  "Supporto legale",
  "Organizzazione",
  "Innovazione",
  "Creatività",
  "Musica",
  "Video",
  "Presentazioni",
  "Marketing",
  "Comunicazione"
];

let keepersConfig = {};
let macrossConfig = {};
let suggerimentiConfig = { subAreas: {}, macroKeeperAffinity: {} };

let currentMacross = {
  code: "MACROSS-A2-AO",
  keepers: ["A", "O"],
  power: 80,
  moduleX: false
};

// Contesto UI corrente (macro/sotto-area selezionata)
let currentContext = {
  macro: null,
  sub: null
};

// SVG geometry constants
const CX = 250;
const CY = 250;
const BASE_R = 120;          // raggio "base" del poligono
const POWER_R_MIN = 70;      // dentro al centro (vicino al cerchio)
const POWER_R_MAX = 200;     // verso l'esterno
const LABEL_R = 232;         // raggio per le etichette macro
const SECTOR_R_OUTER = 220;  // raggio dei settori cliccabili
const SECTOR_R_INNER = 72;   // raggio interno dei settori (fuori dal centro)

document.addEventListener("DOMContentLoaded", async () => {
  await loadConfigs();
  renderQuadrantStructure();
  renderKeeperSidebar();
  highlightSelectedKeepers();
  updateMacross(currentMacross);
  setupArchivistaUI();
  setupThemeToggle();
});

/**
 * Carica config da JSON (keepers.json, macross.json, suggerimenti.json)
 */
async function loadConfigs() {
  try {
    const [keepersRes, macrossRes, suggRes] = await Promise.all([
      fetch("keepers.json"),
      fetch("macross.json"),
      fetch("suggerimenti.json")
    ]);
    keepersConfig = await keepersRes.json();
    macrossConfig = await macrossRes.json();
    suggerimentiConfig = await suggRes.json();
  } catch (e) {
    console.error("Errore caricamento config:", e);
  }
}

/* =====================================================
   QUADRANTE — struttura SVG dinamica
   ===================================================== */

function renderQuadrantStructure() {
  renderSpokes();
  renderSectors();
  renderMacroLabels();
}

function renderSpokes() {
  const g = document.getElementById("spokes");
  if (!g) return;
  g.innerHTML = "";
  macroAreas.forEach((_, i) => {
    const angle = angleFor(i);
    const x1 = CX + 60 * Math.cos(angle);
    const y1 = CY + 60 * Math.sin(angle);
    const x2 = CX + 200 * Math.cos(angle);
    const y2 = CY + 200 * Math.sin(angle);
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("class", "spoke");
    g.appendChild(line);
  });
}

function renderSectors() {
  const g = document.getElementById("sectors");
  if (!g) return;
  g.innerHTML = "";
  const step = (2 * Math.PI) / macroAreas.length;

  macroAreas.forEach((macro, i) => {
    const a0 = angleFor(i) - step / 2;
    const a1 = angleFor(i) + step / 2;
    const path = sectorPath(CX, CY, SECTOR_R_INNER, SECTOR_R_OUTER, a0, a1);
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", path);
    p.setAttribute("class", "sector");
    p.setAttribute("data-macro", macro);
    p.setAttribute("data-testid", `sector-${slug(macro)}`);
    p.addEventListener("click", () => selectMacroArea(macro));
    p.addEventListener("mouseenter", () => highlightMacroArea(macro, true));
    p.addEventListener("mouseleave", () => highlightMacroArea(macro, false));
    g.appendChild(p);
  });
}

function renderMacroLabels() {
  const g = document.getElementById("macro-labels");
  if (!g) return;
  g.innerHTML = "";
  macroAreas.forEach((macro, i) => {
    const angle = angleFor(i);
    const x = CX + LABEL_R * Math.cos(angle);
    const y = CY + LABEL_R * Math.sin(angle);
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("x", x);
    t.setAttribute("y", y);
    t.setAttribute("class", "macro-label");
    t.setAttribute("data-macro", macro);
    t.setAttribute("data-testid", `label-${slug(macro)}`);
    t.textContent = macro;
    t.addEventListener("click", () => selectMacroArea(macro));
    t.addEventListener("mouseenter", () => highlightMacroArea(macro, true));
    t.addEventListener("mouseleave", () => highlightMacroArea(macro, false));
    g.appendChild(t);
  });
}

function angleFor(i) {
  // -90° (top) + i * 30°  →  radianti
  return ((-90 + i * (360 / macroAreas.length)) * Math.PI) / 180;
}

// SVG path "anello settore"
function sectorPath(cx, cy, rInner, rOuter, a0, a1) {
  const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0o, y0o] = p(rOuter, a0);
  const [x1o, y1o] = p(rOuter, a1);
  const [x0i, y0i] = p(rInner, a0);
  const [x1i, y1i] = p(rInner, a1);
  const largeArc = a1 - a0 > Math.PI ? 1 : 0;
  return [
    `M ${x0o} ${y0o}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x1o} ${y1o}`,
    `L ${x1i} ${y1i}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${x0i} ${y0i}`,
    "Z"
  ].join(" ");
}

function slug(s) {
  return s.toLowerCase()
    .replace(/à|á/g, "a").replace(/è|é/g, "e")
    .replace(/ì|í/g, "i").replace(/ò|ó/g, "o")
    .replace(/ù|ú/g, "u").replace(/[^a-z0-9]+/g, "-");
}

/* =====================================================
   KEEPER SIDEBAR
   ===================================================== */

function renderKeeperSidebar() {
  const list = document.getElementById("keeper-list");
  if (!list) return;
  list.innerHTML = "";

  Object.values(keepersConfig).forEach((k) => {
    const item = document.createElement("div");
    item.className = "keeper-item";
    item.dataset.id = k.id;
    item.dataset.testid = `keeper-${k.id}`;
    item.setAttribute("data-testid", `keeper-${k.id}`);
    item.title = k.role || k.name;

    const colorDot = document.createElement("div");
    colorDot.className = "keeper-color";
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue(k.colorVar).trim();
    colorDot.style.backgroundColor = color;
    colorDot.style.color = color; // per il glow via currentColor

    const name = document.createElement("div");
    name.className = "keeper-name";
    name.textContent = k.name;

    const id = document.createElement("div");
    id.className = "keeper-id";
    id.textContent = k.id;

    item.appendChild(colorDot);
    item.appendChild(name);
    item.appendChild(id);

    item.addEventListener("click", () => toggleKeeper(k.id));

    list.appendChild(item);
  });
}

/**
 * Seleziona/deseleziona Keeper
 */
function toggleKeeper(id) {
  const idx = currentMacross.keepers.indexOf(id);
  if (idx === -1) {
    if (currentMacross.keepers.length >= 4) {
      // Max 4 slot → ruota fuori il primo
      currentMacross.keepers.shift();
    }
    currentMacross.keepers.push(id);
  } else {
    currentMacross.keepers.splice(idx, 1);
  }
  highlightSelectedKeepers();
  // Aggiorna code MACROSS in base ai Keeper selezionati
  currentMacross.code = computeMacrossCode(currentMacross.keepers);
  currentMacross.power = computePower(currentMacross.keepers, currentContext);
  currentMacross.moduleX = currentMacross.power < 70;
  updateMacross(currentMacross);
}

/**
 * Evidenzia Keeper selezionati + Keeper consigliati per il contesto
 */
function highlightSelectedKeepers() {
  const items = document.querySelectorAll(".keeper-item");
  const suggestedIds = getSuggestedKeepers(currentContext);

  items.forEach((item) => {
    const id = item.dataset.id;
    item.classList.toggle("keeper-selected", currentMacross.keepers.includes(id));
    item.classList.toggle("keeper-suggested",
      suggestedIds.includes(id) && !currentMacross.keepers.includes(id));
  });
}

/**
 * Calcola i Keeper consigliati in base al contesto (macro/sotto-area).
 * Ritorna la lista di id ordinati per affinità decrescente.
 */
function getSuggestedKeepers(ctx) {
  if (!ctx || !ctx.macro) return [];
  const aff = (suggerimentiConfig.macroKeeperAffinity || {})[ctx.macro];
  if (!aff) return [];
  let entries = Object.entries(aff);

  // Se è selezionata una sotto-area, possiamo dare bonus ai Keeper
  // contenuti nel codice MACROSS suggerito per quella sotto-area
  if (ctx.sub) {
    const code = (macrossConfig[ctx.macro] || {})[ctx.sub];
    if (code) {
      const inCode = extractKeepersFromCode(code);
      entries = entries.map(([k, v]) => [k, v + (inCode.includes(k) ? 0.25 : 0)]);
    }
  }

  return entries
    .sort((a, b) => b[1] - a[1])
    .filter(([, v]) => v >= 0.6)
    .map(([k]) => k);
}

/* =====================================================
   MACROSS — codice + potenza
   ===================================================== */

/**
 * Calcola il codice MACROSS in base ai Keeper selezionati.
 * Esempio: ["A","O"] -> "MACROSS-A2-AO"   ["S","G","W"] -> "MACROSS-S3-SGW"
 */
function computeMacrossCode(keepers) {
  if (!keepers || keepers.length === 0) return "MACROSS-NULL";
  const first = keepers[0];
  const n = keepers.length;
  return `MACROSS-${first}${n}-${keepers.join("")}`;
}

function extractKeepersFromCode(code) {
  // Formato: MACROSS-<X><N>-<XYZ>
  if (!code) return [];
  const parts = code.split("-");
  if (parts.length < 3) return [];
  return parts[2].split("");
}

/**
 * Potenza indicativa (0–100) basata su:
 * - power base di ciascun Keeper coinvolto (keepers.json)
 * - affinità con la macro-area corrente (suggerimenti.json)
 * - bonus se contiene i Keeper del MACROSS consigliato per la sotto-area
 */
function computePower(keepers, ctx) {
  if (!keepers || keepers.length === 0) return 0;

  const aff = (ctx && ctx.macro)
    ? (suggerimentiConfig.macroKeeperAffinity || {})[ctx.macro] || {}
    : {};

  let total = 0;
  keepers.forEach((id) => {
    const k = keepersConfig[id];
    if (!k) return;
    const a = aff[id] != null ? aff[id] : 0.5; // affinità neutra fuori contesto
    total += (k.power || 80) * a;
  });

  // Media pesata per numero di Keeper, con bonus diversità (max 4)
  let avg = total / keepers.length;

  // Bonus se contiene i Keeper consigliati per la sotto-area
  if (ctx && ctx.macro && ctx.sub) {
    const code = (macrossConfig[ctx.macro] || {})[ctx.sub];
    if (code) {
      const inCode = extractKeepersFromCode(code);
      const hit = inCode.filter((k) => keepers.includes(k)).length;
      avg += hit * 4;
    }
  }

  // Bonus mix (2–3 Keeper diversi è ottimo)
  if (keepers.length >= 2 && keepers.length <= 3) avg += 3;
  if (keepers.length === 4) avg += 1;

  return Math.max(0, Math.min(100, Math.round(avg)));
}

/**
 * Aggiorna centro MACROSS
 */
function updateMacross(macross) {
  const codeEl = document.getElementById("macross-code");
  const powerEl = document.getElementById("macross-power");
  const moduleXEl = document.getElementById("module-x-state");

  codeEl.textContent = macross.code;
  powerEl.textContent = `Potenza: ${macross.power}`;
  moduleXEl.textContent = `Modulo X: ${macross.moduleX ? "ON" : "OFF"}`;

  updatePolygon(macross);
  updateSlots(macross);
  activateModuleX(macross);
  updateQuadrantFooter(macross);
}

/**
 * Poligono radiale: usa la POTENZA REALE per macro-area.
 * Per ogni macro-area, calcoliamo un'affinità potenziale data dai Keeper attivi
 * (suggerimenti.macroKeeperAffinity[macro][keeper] * keeper.power) e mappiamo
 * il valore [0..100] sul raggio [POWER_R_MIN..POWER_R_MAX].
 */
function updatePolygon(macross) {
  const polygon = document.getElementById("power-polygon");
  const verticesG = document.getElementById("power-vertices");
  if (!polygon) return;

  const affMap = suggerimentiConfig.macroKeeperAffinity || {};
  const points = [];
  const peakValues = [];

  macroAreas.forEach((macro, i) => {
    const angle = angleFor(i);
    const value = macroPotentialValue(macro, macross.keepers, affMap);
    peakValues.push(value);
    const r = POWER_R_MIN + ((value / 100) * (POWER_R_MAX - POWER_R_MIN));
    const x = CX + r * Math.cos(angle);
    const y = CY + r * Math.sin(angle);
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  });

  polygon.setAttribute("points", points.join(" "));

  // Vertici (dots) — refresh
  if (verticesG) {
    verticesG.innerHTML = "";
    const max = Math.max(...peakValues, 1);
    macroAreas.forEach((macro, i) => {
      const angle = angleFor(i);
      const value = peakValues[i];
      const r = POWER_R_MIN + ((value / 100) * (POWER_R_MAX - POWER_R_MIN));
      const x = CX + r * Math.cos(angle);
      const y = CY + r * Math.sin(angle);
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", x.toFixed(2));
      c.setAttribute("cy", y.toFixed(2));
      c.setAttribute("r", value === max ? 4 : 2.4);
      c.setAttribute("class", value === max ? "power-vertex peak" : "power-vertex");
      verticesG.appendChild(c);
    });
  }
}

/**
 * Valore potenziale per una macro-area, dati i Keeper attivi.
 * 0 se nessun Keeper, max 100.
 */
function macroPotentialValue(macro, keepers, affMap) {
  if (!keepers || keepers.length === 0) return 0;
  const aff = affMap[macro] || {};
  let acc = 0;
  let count = 0;
  keepers.forEach((id) => {
    const k = keepersConfig[id];
    if (!k) return;
    const a = aff[id] != null ? aff[id] : 0.4;
    acc += (k.power || 80) * a;
    count += 1;
  });
  if (count === 0) return 0;
  return Math.max(0, Math.min(100, Math.round(acc / count)));
}

/**
 * Colora gli slot Keeper nel centro in base ai Keeper selezionati
 */
function updateSlots(macross) {
  const slots = document.querySelectorAll(".slot-circle");
  slots.forEach((slot, i) => {
    const id = macross.keepers[i];
    if (id && keepersConfig[id]) {
      const color = getComputedStyle(document.documentElement)
        .getPropertyValue(keepersConfig[id].colorVar).trim();
      slot.style.color = color;
      slot.classList.add("filled");
    } else {
      slot.classList.remove("filled");
      slot.style.color = "";
    }
  });
}

/**
 * Modulo X: triangolo giallo + glow ciano se potenza < 70
 */
function activateModuleX(macross) {
  const warning = document.getElementById("module-x-warning");
  const shouldShow = (macross.power < 70 || macross.moduleX) && macross.keepers.length > 0;
  if (!warning) return;
  if (shouldShow) {
    warning.classList.remove("hidden");
  } else {
    warning.classList.add("hidden");
  }
}

function updateQuadrantFooter(macross) {
  const sel = document.getElementById("qf-selected");
  const bar = document.getElementById("qf-bar-fill");
  const mx  = document.getElementById("qf-modulex");
  if (sel) sel.textContent = `${macross.keepers.length} / 4`;
  if (bar) {
    bar.style.width = `${macross.power}%`;
    bar.classList.toggle("low", macross.power < 70);
  }
  if (mx) mx.textContent = (macross.power < 70 || macross.moduleX) && macross.keepers.length > 0 ? "ON" : "OFF";
}

/* =====================================================
   INTERAZIONE — macro-area, sotto-area, highlight
   ===================================================== */

function selectMacroArea(macro) {
  currentContext.macro = macro;
  currentContext.sub = null;
  updateContextHud();
  renderSubAreas(macro);
  highlightActiveMacroVisual(macro);
  highlightSelectedKeepers();
  currentMacross.power = computePower(currentMacross.keepers, currentContext);
  currentMacross.moduleX = currentMacross.power < 70;
  updateMacross(currentMacross);
}

function highlightMacroArea(macro, on) {
  // Hover visivo
  document.querySelectorAll(`.sector[data-macro="${cssEscape(macro)}"]`)
    .forEach(el => el.classList.toggle("active", on || currentContext.macro === macro));
  document.querySelectorAll(`.macro-label[data-macro="${cssEscape(macro)}"]`)
    .forEach(el => el.classList.toggle("active", on || currentContext.macro === macro));
}

function highlightActiveMacroVisual(macro) {
  document.querySelectorAll(".sector").forEach(el => {
    el.classList.toggle("active", el.getAttribute("data-macro") === macro);
  });
  document.querySelectorAll(".macro-label").forEach(el => {
    el.classList.toggle("active", el.getAttribute("data-macro") === macro);
  });
}

function cssEscape(s) {
  return (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/"/g, '\\"');
}

function updateContextHud() {
  const m = document.getElementById("ctx-macro");
  const s = document.getElementById("ctx-sub");
  if (m) m.textContent = currentContext.macro || "—";
  if (s) s.textContent = currentContext.sub || "—";
  const hint = document.getElementById("sub-hint");
  if (hint) hint.textContent = currentContext.macro
    ? `Sotto-aree di ${currentContext.macro}`
    : "Seleziona una macro-area";
}

function renderSubAreas(macro) {
  const list = document.getElementById("subarea-list");
  if (!list) return;
  list.innerHTML = "";
  const subs = (suggerimentiConfig.subAreas || {})[macro] || Object.keys(macrossConfig[macro] || {});
  subs.forEach((sub) => {
    const b = document.createElement("button");
    b.className = "subarea-item";
    b.textContent = sub;
    b.setAttribute("data-testid", `subarea-${slug(sub)}`);
    b.addEventListener("click", () => selectSubArea(macro, sub));
    list.appendChild(b);
  });
}

function selectSubArea(macro, sub) {
  currentContext.macro = macro;
  currentContext.sub = sub;
  // Mostra MACROSS consigliato nel centro (suggerito da macross.json)
  const code = (macrossConfig[macro] || {})[sub];
  if (code) {
    currentMacross.code = code;
    currentMacross.keepers = extractKeepersFromCode(code);
  }
  currentMacross.power = computePower(currentMacross.keepers, currentContext);
  currentMacross.moduleX = currentMacross.power < 70;

  document.querySelectorAll(".subarea-item").forEach(el => {
    el.classList.toggle("active", el.textContent === sub);
  });

  updateContextHud();
  highlightSelectedKeepers();
  updateMacross(currentMacross);
}

/* =====================================================
   ARCHIVISTA UI (chat collassabile / popout)
   ===================================================== */

function setupArchivistaUI() {
  const panel = document.getElementById("archivista-panel");
  const toggleBtn = document.getElementById("archivista-toggle");
  const popoutBtn = document.getElementById("archivista-popout");
  const input = document.getElementById("archivista-input-text");
  const sendBtn = document.getElementById("archivista-send");
  const header = document.getElementById("archivista-header");
  const handle = document.getElementById("resize-handle");

  // Messaggio iniziale
  addArchivistaMessage("system", "Archivista pronto. Prova: «consigliami Keeper per Creatività/Logo»");

  toggleBtn.addEventListener("click", () => {
    panel.classList.toggle("archivista-collapsed");
  });

  popoutBtn.addEventListener("click", () => {
    panel.classList.toggle("archivista-popout");
    panel.classList.remove("archivista-collapsed");
    if (panel.classList.contains("archivista-popout")) {
      addArchivistaMessage("system", "Modalità flottante attivata — trascina l'header per spostare, l'angolo per ridimensionare.");
    } else {
      // reset stili inline
      panel.style.left = "";
      panel.style.top = "";
      panel.style.width = "";
      panel.style.height = "";
    }
  });

  const send = () => {
    const text = input.value.trim();
    if (!text) return;
    addArchivistaMessage("user", text);
    input.value = "";
    handleArchivistaQuery(text);
  };
  sendBtn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") send();
  });

  // Quick chips
  document.querySelectorAll(".quick-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const q = chip.dataset.quick;
      if (q === "suggerisci") {
        const macro = currentContext.macro || "Creatività";
        const sub = currentContext.sub ? `/${currentContext.sub}` : "";
        input.value = `consigliami Keeper per ${macro}${sub}`;
        send();
      } else if (q === "macross") {
        const macro = currentContext.macro || "Creatività";
        const sub = currentContext.sub || "Logo";
        input.value = `mostra MACROSS per ${sub}`;
        send();
      } else if (q === "aiuto") {
        input.value = "aiuto";
        send();
      }
    });
  });

  // Drag (popout)
  enableDrag(panel, header);
  enableResize(panel, handle);
}

function enableDrag(panel, header) {
  let dragging = false;
  let startX = 0, startY = 0, origLeft = 0, origTop = 0;

  header.addEventListener("mousedown", (e) => {
    if (!panel.classList.contains("archivista-popout")) return;
    if (e.target.closest("button")) return;
    dragging = true;
    const rect = panel.getBoundingClientRect();
    panel.style.left = rect.left + "px";
    panel.style.top = rect.top + "px";
    panel.style.right = "auto";
    origLeft = rect.left;
    origTop = rect.top;
    startX = e.clientX;
    startY = e.clientY;
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    panel.style.left = Math.max(8, origLeft + dx) + "px";
    panel.style.top  = Math.max(8, origTop + dy) + "px";
  });

  window.addEventListener("mouseup", () => { dragging = false; });
}

function enableResize(panel, handle) {
  if (!handle) return;
  let resizing = false;
  let startX = 0, startY = 0, origW = 0, origH = 0;

  handle.addEventListener("mousedown", (e) => {
    if (!panel.classList.contains("archivista-popout")) return;
    resizing = true;
    const rect = panel.getBoundingClientRect();
    origW = rect.width;
    origH = rect.height;
    startX = e.clientX;
    startY = e.clientY;
    e.preventDefault();
    e.stopPropagation();
  });

  window.addEventListener("mousemove", (e) => {
    if (!resizing) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    panel.style.width  = Math.max(280, origW + dx) + "px";
    panel.style.height = Math.max(280, origH + dy) + "px";
  });

  window.addEventListener("mouseup", () => { resizing = false; });
}

/**
 * Aggiunge messaggio in chat Archivista (supporta HTML basico)
 */
function addArchivistaMessage(type, html) {
  const chat = document.getElementById("archivista-chat");
  const msg = document.createElement("div");
  msg.className = `archivista-message ${type}`;
  msg.innerHTML = html;
  chat.appendChild(msg);
  chat.scrollTop = chat.scrollHeight;
}

/**
 * Gestione query Archivista — vedi archivista.js per il parser/router.
 */
function handleArchivistaQuery(text) {
  // Delega ad Archivista (file separato)
  if (window.Archivista && typeof window.Archivista.handle === "function") {
    const reply = window.Archivista.handle(text, {
      keepers: keepersConfig,
      macross: macrossConfig,
      suggerimenti: suggerimentiConfig,
      currentMacross,
      currentContext,
      macroAreas
    });
    if (reply && reply.html) {
      addArchivistaMessage("archivista", reply.html);
    }
    // Eventuali side effects (es: selezione sotto-area)
    if (reply && reply.applyContext) {
      const { macro, sub } = reply.applyContext;
      if (macro) selectMacroArea(macro);
      if (sub && macro) selectSubArea(macro, sub);
    }
  } else {
    addArchivistaMessage("archivista", "Archivista non disponibile.");
  }
}

/* =====================================================
   THEME TOGGLE (dark/light)
   ===================================================== */

function setupThemeToggle() {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return;
  const saved = localStorage.getItem("mb-theme") || "dark";
  document.documentElement.setAttribute("data-theme", saved);

  btn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("mb-theme", next);
    // Riapplica colori dot Keeper (recompute computed style)
    renderKeeperSidebar();
    highlightSelectedKeepers();
    updateSlots(currentMacross);
  });
}
