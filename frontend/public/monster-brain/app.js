/* =====================================================
   SIM IS REAL · app.js
   ===================================================== */

// ---- UIAdapter loader (dynamic import, no HTML changes needed) ----
window._UIAdapter = null;
window._UIAdapterReady = (async () => {
  if (typeof globalThis.global === 'undefined') globalThis.global = globalThis;
  try {
    const mod = await import('./ui-adapter.js');
    window._UIAdapter = mod.UIAdapter;
    console.log('[MB] UIAdapter loaded — runtime active. Keepers:', mod.UIAdapter.getRegistry().map(k => k.id).join(','));
  } catch (e) {
    console.warn('[MB] UIAdapter load failed — fallback to simulated Overseer:', e && e.message);
  }
})();

function formatOverseerReply(ov) {
  if (!ov) return '...';
  if (typeof ov === 'string') {
    return escapeHtml(ov)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
      .replace(/_([^_\n]+)_/g, '<i>$1</i>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
  }
  if (!ov.ok) {
    return `⚠️ Errore runtime: <code>${(ov.error && ov.error.kind) || 'unknown'}</code> — ${escapeHtml((ov.error && ov.error.message) || '')}`;
  }
  const r0 = ov.results && ov.results[0];
  if (!r0) return 'Nessun Keeper ha risposto.';
  const out = (r0.result && r0.result.data && r0.result.data.data) || (r0.result && r0.result.data) || {};
  const action = out.action || 'risposta';
  let body = '';
  if (Array.isArray(out.ideas)) {
    body = '<ul>' + out.ideas.map(i => `<li>${escapeHtml(String(i))}</li>`).join('') + '</ul>';
  } else if (out.summary) {
    body = escapeHtml(out.summary);
  } else if (out.reframed) {
    body = escapeHtml(out.reframed);
  } else if (Array.isArray(out.checklist)) {
    body = '<ul>' + out.checklist.map(c => `<li>${escapeHtml(c.item || '')}</li>`).join('') + '</ul>';
  } else if (Array.isArray(out.projection)) {
    body = '<ul>' + out.projection.map(p => `<li>step ${p.step}: <b>${p.value}</b></li>`).join('') + '</ul>';
  } else if (Array.isArray(out.ranked)) {
    body = '<ul>' + out.ranked.slice(0,3).map(r => `<li>${escapeHtml(typeof r.option === 'string' ? r.option : JSON.stringify(r.option))} (focus ${r.focusScore})</li>`).join('') + '</ul>';
  } else if (out.variations) {
    body = '<ul>' + Object.entries(out.variations).map(([k,v]) => `<li><b>${k}</b>: ${escapeHtml(String(v))}</li>`).join('') + '</ul>';
  } else {
    body = '<pre style="font-size:11px;white-space:pre-wrap">' + escapeHtml(JSON.stringify(out, null, 2)) + '</pre>';
  }
  const candidates = (ov.candidates || []).slice(0, 3).map(c => `<code class="macross-code">${c.id}:${c.score}</code>`).join(' ');
  return `<b>${escapeHtml(r0.keeperName || r0.keeperId)}</b> · <i>${escapeHtml(action)}</i> · score <b>${r0.score}</b><br>${body}<div style="font-size:10px;color:var(--muted);margin-top:6px">candidati: ${candidates}</div>`;
}

// ============== STATE ==============
const PROJECT_COLORS = [
  { name: "blue",   value: "#3a7bff" },
  { name: "green",  value: "#3aff7b" },
  { name: "purple", value: "#a43aff" },
  { name: "cyan",   value: "#3afff5" },
  { name: "pink",   value: "#ff3a8c" },
  { name: "amber",  value: "#ffd93a" },
  { name: "orange", value: "#ff8c3a" },
];

let state = {
  activeProjectId: "barca",
  projects: {},      // id → project
  windows: {},       // id → { id, x, y, w, h, minimized, focused, z, type, projectId }
  zCounter: 10,
  selectedMessageIds: new Set(),
  // Modalità Archivista
  modes: {
    deepThink: false,        // Claude Sonnet 4.5
    autoOverseer: true,      // chiama /agent/overseer/auto
    brainstorm: false,       // mic continuo + TTS auto
  },
  intensity: { creativity: 50, code: 50, logic: 50, aesthetics: 50 },
  agentsCatalogue: [],       // popolato dal backend
};

const SIM_DATA = window.SIM_DATA = {
  keepers: {},
  macross: {},
  suggerimenti: {},
};

// ============== HELPERS ==============
function uid(prefix = "id") {
  return prefix + "-" + Math.random().toString(36).slice(2, 9);
}
function initials(name) {
  return (name || "?").trim().charAt(0).toUpperCase();
}
function nowISO() { return new Date().toISOString(); }
function hexToRgba(hex, alpha = 1) {
  const c = hex.replace("#", "");
  const r = parseInt(c.substr(0, 2), 16),
        g = parseInt(c.substr(2, 2), 16),
        b = parseInt(c.substr(4, 2), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
function escapeHtml(s) {
  return (s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ============== STORAGE ==============
const STORAGE_KEY = "sim-is-real-state-v1";
function saveState() {
  try {
    const lean = {
      activeProjectId: state.activeProjectId,
      projects: state.projects,
      windows: state.windows,
      zCounter: state.zCounter,
      modes: state.modes,
      intensity: state.intensity,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lean));
  } catch (e) { console.warn("save fail", e); }
}
// Espone allo script monster-extra.js
window.__state = state;
window.__saveState = saveState;
window.__renderAll = () => { try { renderAll(); } catch {} };
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) { return null; }
}

// ============== BOOT ==============
document.addEventListener("DOMContentLoaded", async () => {
  await loadConfigs();
  bootState();
  bindUI();
  renderAll();
});

async function loadConfigs() {
  try {
    const [k, m, s] = await Promise.all([
      fetch("keepers.json").then(r => r.json()),
      fetch("macross.json").then(r => r.json()),
      fetch("suggerimenti.json").then(r => r.json()),
    ]);
    SIM_DATA.keepers = k;
    SIM_DATA.macross = m;
    SIM_DATA.suggerimenti = s;
  } catch (e) { console.error("config load fail", e); }
}

function bootState() {
  const persisted = loadState();
  if (persisted && persisted.projects && Object.keys(persisted.projects).length) {
    state.activeProjectId = persisted.activeProjectId;
    state.projects = persisted.projects;
    state.windows = persisted.windows || {};
    state.zCounter = persisted.zCounter || 10;
    // Forziamo tutte le finestre come minimizzate al boot per non sovrapporre al main
    Object.values(state.windows).forEach(w => { w.minimized = true; w.focused = false; });
    return;
  }
  // Default: progetto "Barca"
  const barca = {
    id: "barca",
    name: "Barca",
    color: PROJECT_COLORS[0].value,
    overseer: "Marina",
    icon: "B",
    type: "main",
    parentId: null,
    keepers: ["A", "O"],
    activeAgents: ["analytica","spark","wildshift","growflow","empathos","calmmind","orderly","evoker_cad","evoker_media","evoker_photo","evoker_audio","evoker_rover"],
    macrossCode: "MACROSS-A2-AO",
    power: 80,
    messages: [],
    sessionId: "barca-" + Date.now(),
    assets: [],
  };
  state.projects.barca = barca;
  barca.messages.push({
    id: uid("msg"),
    role: "overseer",
    text: window.Overseer.greet(barca),
    ts: nowISO(),
  });
}

function getActiveProject() { return state.projects[state.activeProjectId]; }

// ============== UI BINDING ==============
function bindUI() {
  document.getElementById("chat-send").addEventListener("click", sendChatMessage);
  document.getElementById("chat-input-text").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage();
    }
  });
  document.getElementById("chat-input-text").addEventListener("input", autoResizeTextarea);

  document.getElementById("cr-clear").addEventListener("click", clearActiveProjectChat);

  document.getElementById("btn-create-parallel").addEventListener("click", openParallelModal);
  document.getElementById("btn-clear-sel").addEventListener("click", clearSelection);

  document.getElementById("parallel-cancel").addEventListener("click", closeParallelModal);
  document.getElementById("parallel-cancel-x").addEventListener("click", closeParallelModal);
  document.getElementById("parallel-create").addEventListener("click", confirmParallelCreate);

  document.getElementById("new-project-btn").addEventListener("click", openNewProjectModal);
  document.getElementById("new-proj-cancel").addEventListener("click", closeNewProjectModal);
  document.getElementById("new-proj-cancel-x").addEventListener("click", closeNewProjectModal);
  document.getElementById("new-proj-create").addEventListener("click", confirmNewProject);

  document.getElementById("open-macross").addEventListener("click", () => openMacrossWindow());

  // Engine panel buttons
  document.querySelectorAll('[data-engine]').forEach(btn => {
    btn.addEventListener('click', () => openEngineWindow(btn.dataset.engine));
  });

  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

  document.getElementById("project-pill").addEventListener("click", toggleProjectMenu);
  document.addEventListener("click", (e) => {
    const menu = document.getElementById("project-menu");
    const pill = document.getElementById("project-pill");
    if (!menu.contains(e.target) && !pill.contains(e.target)) {
      menu.classList.add("hidden");
    }
  });

  // theme persistence
  const t = localStorage.getItem("sim-theme") || "dark";
  document.documentElement.setAttribute("data-theme", t);

  // Build color pickers
  buildColorPicker("parallel-colors", PROJECT_COLORS[1].value);
  buildColorPicker("new-proj-colors", PROJECT_COLORS[2].value);
}

function autoResizeTextarea(e) {
  const t = e.target;
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight, 180) + "px";
}

function buildColorPicker(containerId, defaultValue) {
  const c = document.getElementById(containerId);
  c.innerHTML = "";
  PROJECT_COLORS.forEach((col) => {
    const s = document.createElement("div");
    s.className = "color-swatch";
    s.style.backgroundColor = col.value;
    s.style.color = col.value;
    s.dataset.color = col.value;
    if (col.value === defaultValue) s.classList.add("selected");
    s.addEventListener("click", () => {
      c.querySelectorAll(".color-swatch").forEach(x => x.classList.remove("selected"));
      s.classList.add("selected");
    });
    c.appendChild(s);
  });
}
function getPickedColor(containerId) {
  const sel = document.querySelector(`#${containerId} .color-swatch.selected`);
  return sel ? sel.dataset.color : PROJECT_COLORS[0].value;
}

function toggleProjectMenu() {
  const menu = document.getElementById("project-menu");
  menu.classList.toggle("hidden");
  if (!menu.classList.contains("hidden")) renderProjectMenu();
}
function renderProjectMenu() {
  const menu = document.getElementById("project-menu");
  menu.innerHTML = "";
  Object.values(state.projects).forEach((p) => {
    const item = document.createElement("div");
    item.className = "project-menu-item rail-item" + (p.id === state.activeProjectId ? " active" : "");
    item.setAttribute("data-testid", `pm-${p.id}`);
    item.innerHTML = `
      <span class="pm-dot" style="background:${p.color}"></span>
      <span style="flex:1">${escapeHtml(p.name)}</span>
      <span class="pm-tag">${p.type === "sub" ? "sub" : "main"}</span>
      <span class="proj-actions">
        <button class="proj-del-btn" data-testid="proj-del-${p.id}" title="Cancella progetto">🗑</button>
      </span>`;
    item.addEventListener("click", (e) => {
      if (e.target.closest('.proj-del-btn')) return;
      switchProject(p.id);
      document.getElementById("project-menu").classList.add("hidden");
    });
    item.querySelector('.proj-del-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.__deleteProject?.(p.id);
      document.getElementById("project-menu").classList.add("hidden");
    });
    menu.appendChild(item);
  });
}

// ============== THEME ==============
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("sim-theme", next);
}

// ============== ACTIVE PROJECT COLOR (CSS vars) ==============
function applyActiveColor() {
  const p = getActiveProject();
  if (!p) return;
  document.documentElement.style.setProperty("--current-color", p.color);
  document.documentElement.style.setProperty("--current-color-glow", hexToRgba(p.color, 0.45));
  document.documentElement.style.setProperty("--current-color-soft", hexToRgba(p.color, 0.16));
}

// ============== RENDERING ==============
function renderAll() {
  applyActiveColor();
  renderTopbar();
  renderLeftRail();
  renderRightDock();
  renderChat();
  renderTaskbar();
  renderWindows();
  saveState();
}

function renderTopbar() {
  const p = getActiveProject();
  if (!p) return;
  document.getElementById("pp-name").textContent = p.name;
  document.getElementById("pp-dot").style.background = p.color;
  document.getElementById("bc-current").textContent = p.name;
}

function renderLeftRail() {
  // PROJECTS (main only)
  const listP = document.getElementById("projects-list");
  listP.innerHTML = "";
  Object.values(state.projects)
    .filter(p => p.type === "main")
    .forEach((p) => listP.appendChild(buildProjectItem(p)));

  // SOTTO-PROGETTI (of active main project)
  const listS = document.getElementById("subprojects-list");
  listS.innerHTML = "";
  const active = getActiveProject();
  const parentId = active.type === "main" ? active.id : active.parentId;
  const subs = Object.values(state.projects).filter(p => p.type === "sub" && p.parentId === parentId);
  if (!subs.length) {
    listS.innerHTML = '<li class="empty-hint">Seleziona messaggi e clicca <b>"⊕ Crea progetto parallelo"</b></li>';
  } else {
    subs.forEach(p => listS.appendChild(buildProjectItem(p, true)));
  }
  document.getElementById("subs-count").textContent = subs.length;
}

function buildProjectItem(p, isSub) {
  const li = document.createElement("li");
  li.className = "proj-item" + (p.id === state.activeProjectId ? " active" : "");
  li.style.setProperty("--current-color", p.color);
  li.style.setProperty("--proj-color", p.color);
  li.setAttribute("data-testid", `proj-${p.id}`);
  li.innerHTML = `
    <span class="pi-icon" style="background:${p.color}">${escapeHtml(p.icon || initials(p.name))}</span>
    <span class="pi-name">${escapeHtml(p.name)}</span>
    ${isSub ? `<span class="pi-action" title="Apri finestra" data-testid="open-${p.id}">⊡</span>` : ""}`;
  li.addEventListener("click", (e) => {
    if (e.target.classList.contains("pi-action")) {
      e.stopPropagation();
      openSubProjectWindow(p.id);
    } else {
      switchProject(p.id);
    }
  });
  return li;
}

function renderRightDock() {
  const p = getActiveProject();
  if (!p) return;

  // MACROSS mini
  document.getElementById("mm-code").textContent = p.macrossCode || "MACROSS-NULL";
  document.getElementById("mm-power").textContent = p.power || 0;
  document.getElementById("mm-modx").textContent = (p.power < 70 && (p.keepers || []).length) ? "ON ⚠" : "OFF";
  const bar = document.getElementById("mm-bar-fill");
  bar.style.width = (p.power || 0) + "%";
  bar.classList.toggle("low", (p.power || 0) < 70);

  // Agents
  const grid = document.getElementById("agents-grid");
  grid.innerHTML = "";
  const ids = p.keepers || [];
  if (!ids.length) {
    grid.innerHTML = '<div class="empty-hint" style="grid-column:1/-1">— nessun agente attivo —</div>';
  } else {
    ids.forEach((id) => {
      const k = SIM_DATA.keepers[id];
      const color = `var(--keeper-${id})`;
      const chip = document.createElement("div");
      chip.className = "agent-chip active";
      chip.style.color = color;
      chip.setAttribute("data-testid", `agent-${id}`);
      chip.innerHTML = `<span class="ag-dot"></span><span class="ag-name">${k ? k.name : id}</span>`;
      grid.appendChild(chip);
    });
  }

  // Sub-projects in dock
  const dockSubs = document.getElementById("dock-subs");
  dockSubs.innerHTML = "";
  const parentId = p.type === "main" ? p.id : p.parentId;
  const subs = Object.values(state.projects).filter(x => x.type === "sub" && x.parentId === parentId);
  if (!subs.length) {
    dockSubs.innerHTML = '<div class="empty-hint">— nessuno —</div>';
  } else {
    subs.forEach((s) => {
      const row = document.createElement("div");
      row.className = "sub-row";
      row.style.setProperty("--current-color", s.color);
      row.innerHTML = `
        <span class="pi-icon" style="background:${s.color}">${escapeHtml(s.icon || initials(s.name))}</span>
        <span class="pi-name">${escapeHtml(s.name)}</span>
        <span class="sub-actions">
          <button class="sub-act-btn" data-act="open" title="Apri finestra" data-testid="sub-open-${s.id}">⊡</button>
          <button class="sub-act-btn" data-act="switch" title="Vai al progetto">↗</button>
        </span>`;
      row.querySelector('[data-act="open"]').addEventListener("click", () => openSubProjectWindow(s.id));
      row.querySelector('[data-act="switch"]').addEventListener("click", () => switchProject(s.id));
      dockSubs.appendChild(row);
    });
  }
  document.getElementById("dock-subs-count").textContent = subs.length;

  // Ribbon (Overseer info)
  document.getElementById("cr-name").textContent = p.name.toUpperCase();
  document.getElementById("cr-avatar").textContent = p.icon || initials(p.name);
  document.getElementById("cr-avatar").style.background = p.color;
  document.getElementById("cr-status-text").textContent =
    `${p.overseer} · ${p.type === "sub" ? "sub-progetto" : "principale"} · simulato`;

  // textarea placeholder
  document.getElementById("chat-input-text").placeholder = `Scrivi al Overseer ${p.name.toUpperCase()}…`;
}

function renderChat() {
  const p = getActiveProject();
  const scroll = document.getElementById("chat-scroll");
  scroll.innerHTML = "";
  (p.messages || []).forEach((m) => {
    scroll.appendChild(buildMessage(m, p));
  });
  scroll.scrollTop = scroll.scrollHeight;
  updateSelectionBar();
}

function buildMessage(m, project) {
  const wrap = document.createElement("div");
  const isSelected = state.selectedMessageIds.has(m.id);
  wrap.className = `chat-msg ${m.role}${isSelected ? ' selected' : ''}`;
  wrap.dataset.msgId = m.id;
  wrap.setAttribute("data-testid", `msg-${m.id}`);

  const avatarChar = m.role === "user" ? "Tu"
    : m.role === "overseer" ? (project.icon || initials(project.name))
    : "•";

  const avatar = `<div class="cm-avatar">${escapeHtml(avatarChar)}</div>`;
  const meta = [];
  if (m.role === "overseer") meta.push(`<span>${escapeHtml(project.overseer)}</span>`);
  if (m.importedFrom) meta.push(`<span class="cm-imported">⤴ importato da ${escapeHtml(m.importedFrom)}</span>`);
  const metaHtml = meta.length ? `<div class="cm-meta">${meta.join(" · ")}</div>` : "";

  const bubble = `<div class="cm-bubble selectable${isSelected ? ' selected' : ''}" data-msg-id="${m.id}">
    ${m.role !== "system" ? `<span class="cm-checkbox">${isSelected ? "✓" : ""}</span>` : ""}
    <div class="cm-content">${m.text}</div>
    ${metaHtml}
  </div>`;

  if (m.role === "user") {
    wrap.innerHTML = bubble + avatar;
  } else {
    wrap.innerHTML = avatar + bubble;
  }

  if (m.role !== "system") {
    wrap.querySelector(".cm-bubble").addEventListener("click", (e) => {
      if (e.target.tagName === "A" || e.target.tagName === "CODE") return;
      toggleMessageSelection(m.id);
    });
  }
  return wrap;
}

function toggleMessageSelection(id) {
  if (state.selectedMessageIds.has(id)) state.selectedMessageIds.delete(id);
  else state.selectedMessageIds.add(id);
  renderChat();
}
function clearSelection() {
  state.selectedMessageIds.clear();
  renderChat();
}
function updateSelectionBar() {
  const bar = document.getElementById("selection-bar");
  const n = state.selectedMessageIds.size;
  if (n > 0) {
    bar.classList.remove("hidden");
    document.getElementById("sel-count").textContent = n;
  } else {
    bar.classList.add("hidden");
  }
}

// ============== CHAT INTERACTION ==============
async function sendChatMessage() {
  const input = document.getElementById("chat-input-text");
  const text = input.value.trim();
  if (!text && !(window.__processAttachmentsBeforeSend)) return;
  const p = getActiveProject();
  if (!p.sessionId) p.sessionId = p.id + "-" + Date.now();
  if (text) {
    p.messages.push({ id: uid("msg"), role: "user", text: escapeHtml(text), ts: nowISO() });
  }
  input.value = "";
  input.style.height = "auto";

  // 1) Processa attachments via vision endpoint (se presenti)
  if (window.__processAttachmentsBeforeSend) {
    const atts = await window.__processAttachmentsBeforeSend(text, p.name, p.sessionId);
    if (atts && atts.length) {
      atts.forEach(a => {
        p.messages.push({
          id: uid("msg"), role: "overseer", ts: nowISO(),
          text: `📎 <b>${escapeHtml(a.file)}</b><br>` + formatOverseerReply(a.output)
        });
      });
      renderChat();
      saveState();
      if (!text) return;
    }
  }

  // 2) Placeholder Overseer (streaming): mostra ⏳ subito e poi aggiorna token-by-token
  const replyId = uid("msg");
  const replyMsg = { id: replyId, role: "overseer", text: '<span class="streaming-cursor">⏳</span>', ts: nowISO(), streaming: true };
  p.messages.push(replyMsg);
  renderChat();

  await window._UIAdapterReady;
  const modes = state.modes || {};

  // 3) Modalità AUTO → chiama overseer/auto e mostra metadata (intent, agenti scelti, MACROSS)
  if (modes.autoOverseer && window.__callAutoOverseer) {
    try {
      const meta = await window.__callAutoOverseer(text, p);
      const body = formatOverseerReply(meta.output);
      const metaHtml = `<div class="overseer-meta">
        <span class="om-label">intent:</span> ${escapeHtml(meta.intent)}<br>
        <span class="om-label">agents:</span> ${(meta.agents_chosen||[]).join(' → ')}<br>
        <span class="om-label">macross:</span> ${escapeHtml(meta.macross_code)}<br>
        <span class="om-label">intensity:</span> C${meta.intensity.creativity}·Co${meta.intensity.code}·L${meta.intensity.logic}·E${meta.intensity.aesthetics}
      </div>`;
      replyMsg.text = body + metaHtml;
      replyMsg.streaming = false;
      updateMessageInPlace(replyId, replyMsg.text);
      saveState();
      return;
    } catch (e) {
      // fallback al flusso normale
      console.warn('auto-overseer fail, fallback', e);
    }
  }

  // 4) Flusso normale (streaming overseer route per keyword)
  if (window._UIAdapter) {
    try {
      window._UIAdapter.setProject?.(p.name);
      window._UIAdapter.setSession?.(p.sessionId);
      const onChunk = (delta, full) => {
        replyMsg.text = formatOverseerReply(full) + '<span class="streaming-cursor">▍</span>';
        updateMessageInPlace(replyId, replyMsg.text);
      };
      const final = await (window._UIAdapter.streamOverseer
        ? window._UIAdapter.streamOverseer(text, onChunk)
        : window._UIAdapter.runOverseer(text));
      const finalText = typeof final === 'string' ? final : (final?.output || '');
      replyMsg.text = formatOverseerReply(finalText || '...');
      replyMsg.streaming = false;
      updateMessageInPlace(replyId, replyMsg.text);
    } catch (e) {
      replyMsg.text = `⚠️ Runtime error: ${escapeHtml(e.message || String(e))}`;
      replyMsg.streaming = false;
      updateMessageInPlace(replyId, replyMsg.text);
    }
  }
  saveState();
}

// Aggiorna SOLO il contenuto di un messaggio già renderizzato (no re-render totale)
function updateMessageInPlace(msgId, html) {
  const wrap = document.querySelector(`[data-msg-id="${msgId}"]`);
  if (!wrap) { renderChat(); return; }
  const content = wrap.querySelector('.cm-content') || wrap.querySelector('.fw-msg-content');
  if (content) {
    content.innerHTML = html;
    const scroll = document.getElementById('chat-scroll');
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }
}

function clearActiveProjectChat() {
  const p = getActiveProject();
  if (!confirm(`Pulire tutta la chat di ${p.name}?`)) return;
  p.messages = [{
    id: uid("msg"), role: "overseer",
    text: window.Overseer.greet(p), ts: nowISO()
  }];
  state.selectedMessageIds.clear();
  renderChat();
  saveState();
}

// ============== SWITCH PROJECT ==============
function switchProject(id) {
  if (!state.projects[id]) return;
  state.activeProjectId = id;
  state.selectedMessageIds.clear();
  renderAll();
}

// ============== MODAL: NUOVO PARALLELO ==============
function openParallelModal() {
  const p = getActiveProject();
  const count = state.selectedMessageIds.size;
  if (count === 0) {
    // Apri comunque ma con 0 messaggi (l'utente conferma di crearlo vuoto)
  }
  document.getElementById("parallel-import-count").textContent = count;
  document.getElementById("parallel-from").textContent = p.name;
  document.getElementById("parallel-name").value =
    document.getElementById("parallel-name").value || "Nuovo modulo";
  document.getElementById("modal-backdrop").classList.remove("hidden");
}
function closeParallelModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
}
function confirmParallelCreate() {
  const name = document.getElementById("parallel-name").value.trim() || "Nuovo";
  const color = getPickedColor("parallel-colors");
  const overseer = document.getElementById("parallel-overseer").value.trim() || "Tecnico";
  const parent = getActiveProject();

  const id = uid("proj");
  const newProj = {
    id,
    name,
    color,
    overseer,
    icon: initials(name),
    type: "sub",
    parentId: parent.type === "main" ? parent.id : parent.parentId,
    parentName: parent.type === "main" ? parent.name : (state.projects[parent.parentId] || {}).name,
    keepers: parent.keepers ? [...parent.keepers] : ["A","O"],
    activeAgents: parent.activeAgents ? [...parent.activeAgents] : ["analytica","orderly"],
    macrossCode: parent.macrossCode,
    power: parent.power,
    messages: [],
    sessionId: id + "-" + Date.now(),
    assets: [],
  };

  // Saluto Overseer
  newProj.messages.push({
    id: uid("msg"),
    role: "overseer",
    text: window.Overseer.greet(newProj),
    ts: nowISO(),
  });

  // Importa messaggi selezionati
  if (state.selectedMessageIds.size > 0) {
    newProj.messages.push({
      id: uid("msg"),
      role: "system",
      text: `⤴ ${state.selectedMessageIds.size} messaggi importati da <b>${parent.name}</b>`,
      ts: nowISO(),
    });
    parent.messages
      .filter(m => state.selectedMessageIds.has(m.id))
      .forEach(m => {
        newProj.messages.push({
          id: uid("msg"),
          role: m.role,
          text: m.text,
          ts: m.ts,
          importedFrom: parent.name,
        });
      });
  }

  state.projects[id] = newProj;
  state.selectedMessageIds.clear();

  closeParallelModal();
  renderAll();
  // Apri la finestra del nuovo sotto-progetto
  openSubProjectWindow(id);
}

// ============== MODAL: NUOVO PROGETTO PRINCIPALE ==============
function openNewProjectModal() {
  document.getElementById("new-proj-name").value = "";
  document.getElementById("new-proj-overseer").value = "";
  document.getElementById("new-proj-backdrop").classList.remove("hidden");
}
function closeNewProjectModal() {
  document.getElementById("new-proj-backdrop").classList.add("hidden");
}
function confirmNewProject() {
  const name = document.getElementById("new-proj-name").value.trim();
  if (!name) { alert("Inserisci un nome"); return; }
  const color = getPickedColor("new-proj-colors");
  const overseer = document.getElementById("new-proj-overseer").value.trim() || "Overseer";
  const id = name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") || uid("proj");
  const newProj = {
    id,
    name,
    color,
    overseer,
    icon: initials(name),
    type: "main",
    parentId: null,
    keepers: ["A", "O"],
    activeAgents: ["analytica","spark","wildshift","growflow","empathos","calmmind","orderly","evoker_cad","evoker_media","evoker_photo","evoker_audio","evoker_rover"],
    macrossCode: "MACROSS-A2-AO",
    power: 80,
    messages: [],
    sessionId: id + "-" + Date.now(),
    assets: [],
  };
  newProj.messages.push({
    id: uid("msg"), role: "overseer",
    text: window.Overseer.greet(newProj), ts: nowISO()
  });
  state.projects[id] = newProj;
  state.activeProjectId = id;
  closeNewProjectModal();
  renderAll();
}

// ============== WINDOW MANAGER ==============
function openSubProjectWindow(projId) {
  const proj = state.projects[projId];
  if (!proj) return;
  let w = state.windows[projId];
  if (!w) {
    w = {
      id: projId,
      type: "subproject",
      projectId: projId,
      x: 200 + Object.keys(state.windows).length * 40,
      y: 110 + Object.keys(state.windows).length * 30,
      w: 480,
      h: 520,
      minimized: false,
      focused: true,
      z: ++state.zCounter,
    };
    state.windows[projId] = w;
  } else {
    w.minimized = false;
    w.focused = true;
    w.z = ++state.zCounter;
  }
  focusWindow(projId);
  renderWindows();
  renderTaskbar();
  saveState();
}

function openMacrossWindow() {
  const id = "_macross";
  let w = state.windows[id];
  if (!w) {
    w = {
      id,
      type: "macross",
      projectId: state.activeProjectId,
      x: 280, y: 110, w: 540, h: 580,
      minimized: false, focused: true,
      z: ++state.zCounter,
    };
    state.windows[id] = w;
  } else {
    w.minimized = false;
    w.focused = true;
    w.projectId = state.activeProjectId;
    w.z = ++state.zCounter;
  }
  focusWindow(id);
  renderWindows();
  renderTaskbar();
  saveState();
}

function openEngineWindow(tab = "memory") {
  const id = "_engines";
  let w = state.windows[id];
  if (!w) {
    w = {
      id,
      type: "engines",
      projectId: state.activeProjectId,
      x: 200, y: 90, w: 720, h: 540,
      minimized: false, focused: true,
      z: ++state.zCounter,
      engineTab: tab,
    };
    state.windows[id] = w;
  } else {
    w.minimized = false;
    w.focused = true;
    w.engineTab = tab;
    w.z = ++state.zCounter;
  }
  focusWindow(id);
  renderWindows();
  renderTaskbar();
  saveState();
}

function focusWindow(id) {
  Object.values(state.windows).forEach(w => w.focused = false);
  if (state.windows[id]) {
    state.windows[id].focused = true;
    state.windows[id].z = ++state.zCounter;
  }
}

function minimizeWindow(id) {
  if (state.windows[id]) {
    state.windows[id].minimized = true;
    state.windows[id].focused = false;
    renderWindows();
    renderTaskbar();
    saveState();
  }
}
function closeWindow(id) {
  delete state.windows[id];
  renderWindows();
  renderTaskbar();
  saveState();
}
function maximizeWindow(id) {
  const w = state.windows[id];
  if (!w) return;
  if (w._maxed) {
    Object.assign(w, w._maxed);
    w._maxed = null;
  } else {
    w._maxed = { x: w.x, y: w.y, w: w.w, h: w.h };
    w.x = 20; w.y = 80;
    w.w = window.innerWidth - 40;
    w.h = window.innerHeight - 140;
  }
  renderWindows();
}

function renderWindows() {
  const layer = document.getElementById("windows-layer");
  layer.innerHTML = "";
  const ordered = Object.values(state.windows)
    .filter(w => !w.minimized)
    .sort((a, b) => a.z - b.z);

  ordered.forEach((w) => {
    if (w.type === "subproject") layer.appendChild(buildSubProjectWindow(w));
    else if (w.type === "macross") layer.appendChild(buildMacrossWindow(w));
    else if (w.type === "engines") layer.appendChild(buildEngineWindow(w));
  });
}

function buildSubProjectWindow(w) {
  const proj = state.projects[w.projectId];
  if (!proj) return document.createElement("div");
  const parent = state.projects[proj.parentId];

  const el = document.createElement("div");
  el.className = "floating-window subproject-window" + (w.focused ? " focused" : "");
  el.style.left = w.x + "px";
  el.style.top  = w.y + "px";
  el.style.width = w.w + "px";
  el.style.height = w.h + "px";
  el.style.zIndex = w.z;
  el.style.setProperty("--current-color", proj.color);
  el.style.setProperty("--current-color-glow", hexToRgba(proj.color, 0.45));
  el.style.setProperty("--current-color-soft", hexToRgba(proj.color, 0.16));
  el.setAttribute("data-testid", `window-${w.id}`);

  el.innerHTML = `
    <div class="fw-head">
      <div class="fw-title">
        <div class="fw-icon">${escapeHtml(proj.icon || initials(proj.name))}</div>
        <div>
          <div class="fw-name">${escapeHtml(proj.name.toUpperCase())}</div>
          <div style="font-size:10px;color:var(--muted);font-family:'JetBrains Mono',monospace;margin-top:2px">
            Overseer · ${escapeHtml(proj.overseer)}
          </div>
        </div>
        ${parent ? `<span class="fw-linked" data-act="goto-parent">↗ linked: ${escapeHtml(parent.name)}</span>` : ""}
      </div>
      <div class="fw-controls">
        <button class="fw-ctrl-btn" data-act="send-main" title="Invia selezione al progetto principale">↩</button>
        <button class="fw-ctrl-btn" data-act="minimize" title="Minimizza">_</button>
        <button class="fw-ctrl-btn" data-act="maximize" title="Massimizza">⤢</button>
        <button class="fw-ctrl-btn danger" data-act="close" title="Chiudi">✕</button>
      </div>
    </div>
    <div class="fw-body" data-testid="fw-body-${w.id}">
      ${proj.messages.map(m => buildFloatMsg(m, proj)).join("")}
    </div>
    <div class="fw-foot">
      <textarea data-testid="fw-input-${w.id}" placeholder="Scrivi al Overseer ${escapeHtml(proj.name.toUpperCase())}…" rows="1"></textarea>
      <div class="fw-foot-actions">
        <span style="font-size:10px;color:var(--muted);font-family:'JetBrains Mono',monospace">⏎ invia</span>
        <button class="btn-primary" data-act="send" data-testid="fw-send-${w.id}">Invia ▶</button>
      </div>
    </div>
    <div class="fw-resize"></div>`;

  // events
  el.addEventListener("mousedown", () => focusWindow(w.id));

  el.querySelector('[data-act="minimize"]').addEventListener("click", (e) => { e.stopPropagation(); minimizeWindow(w.id); });
  el.querySelector('[data-act="maximize"]').addEventListener("click", (e) => { e.stopPropagation(); maximizeWindow(w.id); });
  el.querySelector('[data-act="close"]').addEventListener("click", (e) => { e.stopPropagation(); closeWindow(w.id); });
  const sendMain = el.querySelector('[data-act="send-main"]');
  if (sendMain) sendMain.addEventListener("click", (e) => { e.stopPropagation(); sendToMain(w.id); });
  const goto = el.querySelector('[data-act="goto-parent"]');
  if (goto) goto.addEventListener("click", (e) => { e.stopPropagation(); switchProject(proj.parentId); });

  const send = el.querySelector('[data-act="send"]');
  const ta = el.querySelector("textarea");
  async function doSend() {
    const text = ta.value.trim();
    if (!text) return;
    if (!proj.sessionId) proj.sessionId = proj.id + "-" + Date.now();
    proj.messages.push({ id: uid("msg"), role: "user", text: escapeHtml(text), ts: nowISO() });
    ta.value = "";

    const replyId = uid("msg");
    const replyMsg = { id: replyId, role: "overseer", text: '<span class="streaming-cursor">⏳</span>', ts: nowISO(), streaming: true };
    proj.messages.push(replyMsg);
    renderWindows();

    await window._UIAdapterReady;
    if (window._UIAdapter) {
      try {
        window._UIAdapter.setProject?.(proj.name);
        window._UIAdapter.setSession?.(proj.sessionId);
        const onChunk = (delta, full) => {
          replyMsg.text = formatOverseerReply(full) + '<span class="streaming-cursor">▍</span>';
          updateMessageInPlace(replyId, replyMsg.text);
        };
        const final = await (window._UIAdapter.streamOverseer
          ? window._UIAdapter.streamOverseer(text, onChunk)
          : window._UIAdapter.runOverseer(text));
        const finalText = typeof final === 'string' ? final : (final?.output || '');
        replyMsg.text = formatOverseerReply(finalText || '...');
        replyMsg.streaming = false;
        updateMessageInPlace(replyId, replyMsg.text);
      } catch (e) {
        replyMsg.text = `⚠️ Runtime error: ${escapeHtml(e.message || String(e))}`;
        replyMsg.streaming = false;
        updateMessageInPlace(replyId, replyMsg.text);
      }
    } else {
      replyMsg.text = (window.Overseer && window.Overseer.reply) ? window.Overseer.reply(text, proj) : '…';
      replyMsg.streaming = false;
      updateMessageInPlace(replyId, replyMsg.text);
    }
    saveState();
  }
  send.addEventListener("click", doSend);
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); doSend(); }
  });

  enableDrag(el, el.querySelector(".fw-head"), w);
  enableResize(el, el.querySelector(".fw-resize"), w);
  // autoscroll body to bottom
  const body = el.querySelector(".fw-body");
  setTimeout(() => { body.scrollTop = body.scrollHeight; }, 0);
  // Selezione messaggi cliccando le bubble (per "send to main" multi-select)
  body.addEventListener("click", (e) => {
    const bubble = e.target.closest(".fw-bubble");
    if (!bubble) return;
    const id = bubble.getAttribute("data-msg-id");
    if (!id) return;
    if (e.target.tagName === "A" || e.target.tagName === "CODE") return;
    toggleMessageSelection(id);
    // Aggiorna solo la checkbox visivamente
    const cb = bubble.querySelector(".cm-checkbox");
    if (cb) cb.textContent = state.selectedMessageIds.has(id) ? "✓" : "";
    bubble.classList.toggle("selected", state.selectedMessageIds.has(id));
    // Aggiorna anche la selection-bar nella main chat
    updateSelectionBar();
  });
  return el;
}

function buildFloatMsg(m, proj) {
  const avatar = m.role === "user" ? "Tu" : m.role === "overseer" ? (proj.icon || initials(proj.name)) : "•";
  const importedTag = m.importedFrom ? `<span class="cm-imported">⤴ ${escapeHtml(m.importedFrom)}</span>` : "";
  const metaHtml = (m.role === "overseer" || m.importedFrom) ? `<div class="cm-meta">${m.role === "overseer" ? escapeHtml(proj.overseer) : ""} ${importedTag}</div>` : "";
  const avatarHtml = `<div class="cm-avatar">${escapeHtml(avatar)}</div>`;
  const checkbox = m.role !== "system" ? `<span class="cm-checkbox">${state.selectedMessageIds.has(m.id) ? "✓" : ""}</span>` : "";
  const bubbleHtml = `<div class="cm-bubble fw-bubble" data-msg-id="${m.id}">${checkbox}<div class="cm-content">${m.text}</div>${metaHtml}</div>`;
  if (m.role === "user") {
    return `<div class="chat-msg user" data-msg-id="${m.id}">${bubbleHtml}${avatarHtml}</div>`;
  }
  return `<div class="chat-msg ${m.role}" data-msg-id="${m.id}">${avatarHtml}${bubbleHtml}</div>`;
}

function buildMacrossWindow(w) {
  const proj = state.projects[w.projectId] || getActiveProject();
  const el = document.createElement("div");
  el.className = "floating-window macross-window" + (w.focused ? " focused" : "");
  el.style.left = w.x + "px";
  el.style.top  = w.y + "px";
  el.style.width = w.w + "px";
  el.style.height = w.h + "px";
  el.style.zIndex = w.z;
  el.setAttribute("data-testid", `window-macross`);

  el.innerHTML = `
    <div class="fw-head">
      <div class="fw-title">
        <div class="fw-icon">◇</div>
        <div>
          <div class="fw-name">MACROSS</div>
          <div style="font-size:10px;color:var(--muted);font-family:'JetBrains Mono',monospace;margin-top:2px">
            quadrante agenti · progetto ${escapeHtml(proj.name)}
          </div>
        </div>
      </div>
      <div class="fw-controls">
        <button class="fw-ctrl-btn" data-act="minimize">_</button>
        <button class="fw-ctrl-btn" data-act="maximize">⤢</button>
        <button class="fw-ctrl-btn danger" data-act="close">✕</button>
      </div>
    </div>
    <div class="fw-body fw-macross-body" data-testid="macross-body">
      <div class="macross-mount" style="width:100%;height:100%"></div>
    </div>
    <div class="fw-resize"></div>`;

  el.addEventListener("mousedown", () => focusWindow(w.id));
  el.querySelector('[data-act="minimize"]').addEventListener("click", (e) => { e.stopPropagation(); minimizeWindow(w.id); });
  el.querySelector('[data-act="maximize"]').addEventListener("click", (e) => { e.stopPropagation(); maximizeWindow(w.id); });
  el.querySelector('[data-act="close"]').addEventListener("click", (e) => { e.stopPropagation(); closeWindow(w.id); });

  enableDrag(el, el.querySelector(".fw-head"), w);
  enableResize(el, el.querySelector(".fw-resize"), w);

  setTimeout(() => {
    const mount = el.querySelector(".macross-mount");
    if (mount && window.MacrossWidget) window.MacrossWidget.mount(mount, proj);
  }, 10);

  return el;
}

// =====================================================
// ENGINE WINDOW (Memory / Logs / Tasks / Routing)
// =====================================================
function buildEngineWindow(w) {
  const tab = w.engineTab || "memory";
  const el = document.createElement("div");
  el.className = "floating-window engines-window" + (w.focused ? " focused" : "");
  el.style.left = w.x + "px";
  el.style.top = w.y + "px";
  el.style.width = w.w + "px";
  el.style.height = w.h + "px";
  el.style.zIndex = w.z;
  el.setAttribute("data-testid", "window-engines");

  const tabs = [
    { id: "memory",  label: "🧠 MEMORY"  },
    { id: "logs",    label: "📜 LOGS"    },
    { id: "tasks",   label: "✅ TASKS"   },
    { id: "routing", label: "🔀 ROUTING" },
    { id: "agents",  label: "🛡 AGENTI"  },
    { id: "spider",  label: "🕷 SPIDER"  },
    { id: "bb1",     label: "🤖 BB-1"    },
  ];

  el.innerHTML = `
    <div class="fw-head">
      <div class="fw-title">
        <div class="fw-icon">⚙</div>
        <div>
          <div class="fw-name">RUNTIME ENGINES</div>
          <div style="font-size:10px;color:var(--muted);font-family:'JetBrains Mono',monospace;margin-top:2px">
            stato interno SIM IS REAL
          </div>
        </div>
      </div>
      <div class="fw-controls">
        <button class="fw-ctrl-btn" data-act="minimize">_</button>
        <button class="fw-ctrl-btn" data-act="maximize">⤢</button>
        <button class="fw-ctrl-btn danger" data-act="close">✕</button>
      </div>
    </div>
    <div class="fw-body" style="display:flex;flex-direction:column;padding:0">
      <div class="eng-tabs" data-testid="eng-tabs">
        ${tabs.map(t => `<button class="eng-tab ${t.id === tab ? 'active' : ''}" data-tab="${t.id}" data-testid="eng-tab-${t.id}">${t.label}</button>`).join('')}
      </div>
      <div class="eng-content" id="eng-content-${w.id}" data-testid="eng-content"></div>
    </div>
    <div class="fw-resize"></div>`;

  el.addEventListener("mousedown", () => focusWindow(w.id));
  el.querySelector('[data-act="minimize"]').addEventListener("click", (e) => { e.stopPropagation(); minimizeWindow(w.id); });
  el.querySelector('[data-act="maximize"]').addEventListener("click", (e) => { e.stopPropagation(); maximizeWindow(w.id); });
  el.querySelector('[data-act="close"]').addEventListener("click", (e) => { e.stopPropagation(); closeWindow(w.id); });

  el.querySelectorAll('.eng-tab').forEach(t => {
    t.addEventListener('click', () => {
      w.engineTab = t.dataset.tab;
      el.querySelectorAll('.eng-tab').forEach(x => x.classList.toggle('active', x.dataset.tab === w.engineTab));
      renderEngineContent(el.querySelector(`#eng-content-${w.id}`), w.engineTab);
    });
  });

  enableDrag(el, el.querySelector(".fw-head"), w);
  enableResize(el, el.querySelector(".fw-resize"), w);

  setTimeout(() => {
    renderEngineContent(el.querySelector(`#eng-content-${w.id}`), tab);
  }, 0);

  return el;
}

function renderEngineContent(container, tab) {
  if (!container || !window._UIAdapter) return;
  if (tab === "memory")  renderEngineMemory(container);
  else if (tab === "logs")    renderEngineLogs(container);
  else if (tab === "tasks")   renderEngineTasks(container);
  else if (tab === "routing") renderEngineRouting(container);
  else if (tab === "agents")  window.__renderAgentsTab?.(container);
  else if (tab === "spider")  window.__renderSpiderTab?.(container);
  else if (tab === "bb1")     window.__renderBB1Tab?.(container);
}

function renderEngineMemory(container) {
  const snap = window._UIAdapter.getMemory() || { data: {} };
  const entries = Object.entries(snap.data || {});
  container.innerHTML = `
    <div class="eng-toolbar">
      <input id="mem-key" placeholder="chiave" data-testid="mem-key"/>
      <input id="mem-val" placeholder="valore" data-testid="mem-val"/>
      <button class="btn-primary" id="mem-add" data-testid="mem-add">+ Aggiungi</button>
    </div>
    <div data-testid="mem-list">
      ${entries.length === 0
        ? '<div class="eng-empty">— memoria vuota — aggiungi una chiave-valore qui sopra</div>'
        : entries.map(([k, v]) => `
            <div class="eng-row" data-mem-key="${escapeHtml(k)}">
              <span class="er-severity info">KEY</span>
              <span class="er-message"><b>${escapeHtml(k)}</b></span>
              <span class="er-data">${escapeHtml(typeof v === 'string' ? v : JSON.stringify(v))}</span>
              <button class="er-action" data-mem-del="${escapeHtml(k)}">🗑</button>
            </div>`).join('')}
    </div>`;
  container.querySelector('#mem-add')?.addEventListener('click', () => {
    const k = container.querySelector('#mem-key').value.trim();
    const v = container.querySelector('#mem-val').value.trim();
    if (!k) return;
    window._UIAdapter.setMemory(k, v);
    renderEngineMemory(container);
  });
  container.querySelectorAll('[data-mem-del]').forEach(b => {
    b.addEventListener('click', () => {
      window._UIAdapter.deleteMemory(b.dataset.memDel);
      renderEngineMemory(container);
    });
  });
}

function renderEngineLogs(container) {
  const logs = window._UIAdapter.getLogs() || [];
  container.innerHTML = `
    <div class="eng-toolbar">
      <span style="color:var(--muted);font-size:10px">${logs.length} eventi</span>
      <button class="dock-btn" id="logs-clear" data-testid="logs-clear">Pulisci</button>
    </div>
    <div data-testid="logs-list">
      ${logs.length === 0
        ? '<div class="eng-empty">— nessun evento — il runtime non ha ancora loggato nulla</div>'
        : logs.slice(-200).reverse().map(l => `
            <div class="eng-row">
              <span class="er-time">${new Date(l.ts).toLocaleTimeString('it-IT')}</span>
              <span class="er-severity ${escapeHtml(l.s || 'info')}">${escapeHtml(l.s || 'info')}</span>
              <span class="er-message">${escapeHtml(l.m || '')}</span>
              <span class="er-data">${l.d ? escapeHtml(JSON.stringify(l.d)) : ''}</span>
            </div>`).join('')}
    </div>`;
  container.querySelector('#logs-clear')?.addEventListener('click', () => {
    window._UIAdapter.clearLogs();
    renderEngineLogs(container);
  });
}

function renderEngineTasks(container) {
  const tasks = window._UIAdapter.getTasks() || [];
  container.innerHTML = `
    <div class="eng-toolbar">
      <input id="task-input" placeholder="Nuovo task… (descrizione)" data-testid="task-input"/>
      <select id="task-prio" data-testid="task-prio">
        <option value="low">bassa</option>
        <option value="med" selected>media</option>
        <option value="high">alta</option>
      </select>
      <button class="btn-primary" id="task-add" data-testid="task-add">+ Aggiungi</button>
    </div>
    <div data-testid="tasks-list">
      ${tasks.length === 0
        ? '<div class="eng-empty">— nessun task — aggiungine uno qui sopra</div>'
        : tasks.map(t => `
            <div class="eng-row">
              <span class="eng-task-status ${t.status === 'done' ? 'done' : 'pending'}">${t.status || 'pending'}</span>
              <span class="er-severity info">${escapeHtml(t.priority || 'med')}</span>
              <span class="er-message">${escapeHtml(t.title || t.description || '(senza titolo)')}</span>
              <span class="er-time">${new Date(t.createdAt || t.id).toLocaleTimeString('it-IT')}</span>
              ${t.status !== 'done' ? `<button class="er-action" data-task-done="${t.id}">✓</button>` : ''}
              <button class="er-action" data-task-del="${t.id}">🗑</button>
            </div>`).join('')}
    </div>`;
  container.querySelector('#task-add')?.addEventListener('click', () => {
    const title = container.querySelector('#task-input').value.trim();
    const prio = container.querySelector('#task-prio').value;
    if (!title) return;
    window._UIAdapter.addTask({ title, priority: prio });
    renderEngineTasks(container);
  });
  container.querySelectorAll('[data-task-done]').forEach(b => b.addEventListener('click', () => {
    window._UIAdapter.completeTask(b.dataset.taskDone); renderEngineTasks(container);
  }));
  container.querySelectorAll('[data-task-del]').forEach(b => b.addEventListener('click', () => {
    window._UIAdapter.removeTask(b.dataset.taskDel); renderEngineTasks(container);
  }));
}

function renderEngineRouting(container) {
  const rules = window._UIAdapter.getRoutes() || [];
  container.innerHTML = `
    <div class="eng-toolbar">
      <input id="route-kw" placeholder="parole-chiave (separate da virgola)" data-testid="route-kw"/>
      <select id="route-agent" data-testid="route-agent">
        ${window._UIAdapter.getRegistry().filter(a => a.type === 'keeper' || a.type === 'evoker').map(a =>
          `<option value="${a.id}">${a.name}</option>`).join('')}
      </select>
      <button class="btn-primary" id="route-add" data-testid="route-add">+ Aggiungi</button>
    </div>
    <div style="padding:8px 14px;color:var(--muted);font-size:10px;background:var(--panel-deep)">
      Quando l'Overseer riceve un messaggio, scorre queste regole e instrada al primo Keeper/Evoker che matcha.
    </div>
    <div data-testid="routes-list">
      ${rules.length === 0
        ? `<div class="eng-empty">— nessuna regola — l'Overseer userà il default</div>`
        : rules.map((r, idx) => `
            <div class="eng-row">
              <span class="er-severity info">#${idx + 1}</span>
              <span class="er-message"><b>${escapeHtml(r.agent)}</b> ← ${(r.kw || []).map(k => `<code>${escapeHtml(k)}</code>`).join(', ')}</span>
              <button class="er-action" data-route-del="${idx}">🗑</button>
            </div>`).join('')}
    </div>`;
  container.querySelector('#route-add')?.addEventListener('click', () => {
    const kw = container.querySelector('#route-kw').value.split(',').map(s => s.trim()).filter(Boolean);
    const agent = container.querySelector('#route-agent').value;
    if (!kw.length || !agent) return;
    window._UIAdapter.addRoute({ kw, agent });
    renderEngineRouting(container);
  });
  container.querySelectorAll('[data-route-del]').forEach(b => b.addEventListener('click', () => {
    window._UIAdapter.removeRoute(parseInt(b.dataset.routeDel));
    renderEngineRouting(container);
  }));
}

function sendToMain(winId) {
  const proj = state.projects[winId];
  if (!proj || !proj.parentId) return;
  const parent = state.projects[proj.parentId];
  if (!parent) return;

  // Trova i messaggi selezionati che appartengono a questo sub-progetto
  const selectedInSub = proj.messages.filter(m => state.selectedMessageIds.has(m.id));

  let toSend = selectedInSub;
  if (toSend.length === 0) {
    // Fallback: ultimo messaggio Overseer
    const last = [...proj.messages].reverse().find(m => m.role === "overseer");
    if (!last) { alert("Nessun messaggio dell'Overseer da inviare."); return; }
    toSend = [last];
  }

  // Riepilogo importazione
  parent.messages.push({
    id: uid("msg"),
    role: "system",
    text: `⤴ ${toSend.length} messaggi importati da <b>${escapeHtml(proj.name)}</b>`,
    ts: nowISO(),
  });
  toSend.forEach(m => {
    parent.messages.push({
      id: uid("msg"),
      role: m.role === "user" ? "user" : "overseer",
      text: m.text,
      ts: nowISO(),
      importedFrom: proj.name,
    });
  });

  // Pulisci la selezione
  toSend.forEach(m => state.selectedMessageIds.delete(m.id));
  state.activeProjectId = parent.id;
  renderAll();
}

// ============== DRAG & RESIZE ==============
function enableDrag(el, handle, w) {
  let startX, startY, origX, origY, dragging = false;
  handle.addEventListener("mousedown", (e) => {
    if (e.target.closest("button")) return;
    if (e.target.classList && e.target.classList.contains("fw-linked")) return;
    dragging = true;
    startX = e.clientX; startY = e.clientY;
    origX = w.x; origY = w.y;
    document.body.style.userSelect = "none";
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    w.x = Math.max(8, origX + (e.clientX - startX));
    w.y = Math.max(8, origY + (e.clientY - startY));
    el.style.left = w.x + "px";
    el.style.top = w.y + "px";
  });
  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.userSelect = "";
    saveState();
  });
}
function enableResize(el, handle, w) {
  let startX, startY, origW, origH, resizing = false;
  handle.addEventListener("mousedown", (e) => {
    resizing = true;
    startX = e.clientX; startY = e.clientY;
    origW = w.w; origH = w.h;
    e.preventDefault(); e.stopPropagation();
    document.body.style.userSelect = "none";
  });
  window.addEventListener("mousemove", (e) => {
    if (!resizing) return;
    w.w = Math.max(320, origW + (e.clientX - startX));
    w.h = Math.max(240, origH + (e.clientY - startY));
    el.style.width = w.w + "px";
    el.style.height = w.h + "px";
  });
  window.addEventListener("mouseup", () => {
    if (!resizing) return;
    resizing = false;
    document.body.style.userSelect = "";
    saveState();
  });
}

// ============== TASKBAR ==============
function renderTaskbar() {
  const tb = document.getElementById("tb-items");
  tb.innerHTML = "";
  const wins = Object.values(state.windows);
  if (!wins.length) {
    tb.innerHTML = '<span class="tb-empty">— nessuna finestra aperta —</span>';
    return;
  }
  wins.forEach((w) => {
    const proj = state.projects[w.projectId] || { name: "MACROSS", color: "#3a7bff" };
    const item = document.createElement("div");
    item.className = "tb-item" + (w.focused ? " focused" : "");
    item.style.setProperty("--current-color", proj.color);
    item.setAttribute("data-testid", `tb-${w.id}`);
    const label = w.type === "macross" ? `◇ MACROSS · ${proj.name}`
      : w.type === "engines" ? `⚙ ENGINES`
      : `⊡ ${proj.name}`;
    item.innerHTML = `
      <span class="tb-dot"></span>
      <span>${escapeHtml(label)}${w.minimized ? " (min)" : ""}</span>
      <span class="tb-close" title="Chiudi">✕</span>`;
    item.addEventListener("click", (e) => {
      if (e.target.classList.contains("tb-close")) {
        e.stopPropagation();
        closeWindow(w.id);
        return;
      }
      // toggle: se minimizzata → riapri; altrimenti → focus o minimizza
      if (w.minimized) {
        w.minimized = false;
        focusWindow(w.id);
      } else if (w.focused) {
        minimizeWindow(w.id);
        return;
      } else {
        focusWindow(w.id);
      }
      renderWindows();
      renderTaskbar();
      saveState();
    });
    tb.appendChild(item);
  });
}
