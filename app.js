/* =====================================================
   SIM IS REAL · app.js
   Orchestratore principale + Bridge al runtime reale
   Versione COMPLETA con microfono, upload file, 7 Keeper
   ===================================================== */

// ============== BRIDGE TO RUNTIME ==============
import { Bridge } from './bridge.js'

window.MB = { Bridge }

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
  projects: {},
  windows: {},
  zCounter: 10,
  selectedMessageIds: new Set(),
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
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lean));
  } catch (e) { console.warn("save fail", e); }
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) { return null; }
}

// ============== SINTESI VOCALE ==============
async function speakResponse(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'it-IT';
  utterance.rate = 0.9;
  utterance.pitch = 1.0;
  const voices = window.speechSynthesis.getVoices();
  const italianVoice = voices.find(v => v.lang === 'it-IT');
  if (italianVoice) utterance.voice = italianVoice;
  window.speechSynthesis.speak(utterance);
}

// ============== BOOT ==============
document.addEventListener("DOMContentLoaded", async () => {
  await loadConfigs();
  bootState();
  bindUI();
  renderAll();
  
  if (Bridge.isReady && Bridge.isReady()) {
    console.log("✅ Monster Brain runtime collegato");
    const agents = Bridge.getRegistry();
    console.log(`📦 ${agents.length} agenti disponibili`);
  } else {
    console.warn("⚠️ Runtime non disponibile");
  }
});

async function loadConfigs() {
  try {
    const [k, m, s] = await Promise.all([
      fetch("keepers.json").then(r => r.json()).catch(() => ({})),
      fetch("macross.json").then(r => r.json()).catch(() => ({})),
      fetch("suggerimenti.json").then(r => r.json()).catch(() => ({})),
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
    Object.values(state.windows).forEach(w => { w.minimized = true; w.focused = false; });
    return;
  }
  const barca = {
    id: "barca",
    name: "Barca",
    color: PROJECT_COLORS[0].value,
    overseer: "Marina",
    icon: "B",
    type: "main",
    parentId: null,
    keepers: ["A", "O"],
    macrossCode: "MACROSS-A2-AO",
    power: 80,
    messages: [],
  };
  state.projects.barca = barca;
  barca.messages.push({
    id: uid("msg"),
    role: "overseer",
    text: `🧠 Benvenuto nel progetto ${barca.name}.`,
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
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
  document.getElementById("project-pill").addEventListener("click", toggleProjectMenu);
  
  document.addEventListener("click", (e) => {
    const menu = document.getElementById("project-menu");
    const pill = document.getElementById("project-pill");
    if (menu && pill && !menu.contains(e.target) && !pill.contains(e.target)) {
      menu.classList.add("hidden");
    }
  });

  const t = localStorage.getItem("sim-theme") || "dark";
  document.documentElement.setAttribute("data-theme", t);
  buildColorPicker("parallel-colors", PROJECT_COLORS[1].value);
  buildColorPicker("new-proj-colors", PROJECT_COLORS[2].value);

  // ========== AGGIUNTE: MICROFONO E UPLOAD ==========
  const inputArea = document.querySelector('.input-area');
  if (inputArea) {
    // Upload file
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.multiple = true;
    fileInput.id = 'file-upload';
    fileInput.style.marginRight = '8px';
    fileInput.onchange = async (e) => {
      const files = Array.from(e.target.files);
      const p = getActiveProject();
      p.messages.push({ id: uid("msg"), role: "system", text: `📎 Caricati ${files.length} file: ${files.map(f => f.name).join(', ')}`, ts: nowISO() });
      renderChat();
      for (const file of files) {
        const content = await file.text();
        await Bridge.run('analytica', { filename: file.name, content: content, type: file.type });
      }
      p.messages.push({ id: uid("msg"), role: "overseer", text: `✅ Analizzati ${files.length} file`, ts: nowISO() });
      renderChat();
      saveState();
    };
    inputArea.prepend(fileInput);

    // Microfono
    const micBtn = document.createElement('button');
    micBtn.textContent = '🎤';
    micBtn.id = 'mic-btn';
    micBtn.style.marginLeft = '8px';
    micBtn.onclick = () => {
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert('Il tuo browser non supporta il riconoscimento vocale');
        return;
      }
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'it-IT';
      recognition.onresult = async (event) => {
        const text = event.results[0][0].transcript;
        document.getElementById("chat-input-text").value = text;
        sendChatMessage();
      };
      recognition.start();
    };
    inputArea.appendChild(micBtn);
  }
}

function autoResizeTextarea(e) {
  const t = e.target;
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight, 180) + "px";
}

function buildColorPicker(containerId, defaultValue) {
  const c = document.getElementById(containerId);
  if (!c) return;
  c.innerHTML = "";
  PROJECT_COLORS.forEach((col) => {
    const s = document.createElement("div");
    s.className = "color-swatch";
    s.style.backgroundColor = col.value;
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
  if (menu) {
    menu.classList.toggle("hidden");
    if (!menu.classList.contains("hidden")) renderProjectMenu();
  }
}
function renderProjectMenu() {
  const menu = document.getElementById("project-menu");
  if (!menu) return;
  menu.innerHTML = "";
  Object.values(state.projects).forEach((p) => {
    const item = document.createElement("div");
    item.className = "project-menu-item" + (p.id === state.activeProjectId ? " active" : "");
    item.innerHTML = `<span class="pm-dot" style="background:${p.color}"></span><span>${escapeHtml(p.name)}</span><span class="pm-tag">${p.type === "sub" ? "sub" : "main"}</span>`;
    item.addEventListener("click", () => {
      switchProject(p.id);
      menu.classList.add("hidden");
    });
    menu.appendChild(item);
  });
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("sim-theme", next);
}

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
  const ppName = document.getElementById("pp-name");
  const ppDot = document.getElementById("pp-dot");
  const bcCurrent = document.getElementById("bc-current");
  if (ppName) ppName.textContent = p.name;
  if (ppDot) ppDot.style.background = p.color;
  if (bcCurrent) bcCurrent.textContent = p.name;
}

function renderLeftRail() {
  const listP = document.getElementById("projects-list");
  if (listP) {
    listP.innerHTML = "";
    Object.values(state.projects).filter(p => p.type === "main").forEach(p => listP.appendChild(buildProjectItem(p)));
  }
  const listS = document.getElementById("subprojects-list");
  if (listS) {
    listS.innerHTML = "";
    const active = getActiveProject();
    const parentId = active.type === "main" ? active.id : active.parentId;
    const subs = Object.values(state.projects).filter(p => p.type === "sub" && p.parentId === parentId);
    if (!subs.length) {
      listS.innerHTML = '<li class="empty-hint">Seleziona messaggi e clicca "⊕ Crea progetto parallelo"</li>';
    } else {
      subs.forEach(p => listS.appendChild(buildProjectItem(p, true)));
    }
  }
  const subsCount = document.getElementById("subs-count");
  if (subsCount) subsCount.textContent = Object.values(state.projects).filter(p => p.type === "sub").length;
}

function buildProjectItem(p, isSub) {
  const li = document.createElement("li");
  li.className = "proj-item" + (p.id === state.activeProjectId ? " active" : "");
  li.style.setProperty("--proj-color", p.color);
  li.innerHTML = `<span class="pi-icon" style="background:${p.color}">${escapeHtml(p.icon || initials(p.name))}</span><span class="pi-name">${escapeHtml(p.name)}</span>${isSub ? `<span class="pi-action" data-testid="open-${p.id}">⊡</span>` : ""}`;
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

  const mmCode = document.getElementById("mm-code");
  const mmPower = document.getElementById("mm-power");
  const mmModx = document.getElementById("mm-modx");
  const bar = document.getElementById("mm-bar-fill");
  if (mmCode) mmCode.textContent = p.macrossCode || "MACROSS-NULL";
  if (mmPower) mmPower.textContent = p.power || 0;
  if (mmModx) mmModx.textContent = (p.power < 70 && (p.keepers || []).length) ? "ON ⚠" : "OFF";
  if (bar) {
    bar.style.width = (p.power || 0) + "%";
    bar.classList.toggle("low", (p.power || 0) < 70);
  }

  // AGENTS - 7 KEEPER REALI
  const grid = document.getElementById("agents-grid");
  if (grid) {
    grid.innerHTML = "";
    try {
      const allAgents = Bridge.getRegistry();
      const keepers = allAgents.filter(a => a.type === 'keeper');
      keepers.forEach((agent) => {
        const chip = document.createElement("div");
        chip.className = "agent-chip active";
        const colorMap = { blue: '#3a7bff', yellow: '#ffd700', purple: '#a43aff', green: '#3aff7b', red: '#ff3a6b', cyan: '#3afff5', black: '#888' };
        chip.style.borderLeft = `3px solid ${colorMap[agent.color] || '#888'}`;
        chip.innerHTML = `<span class="ag-name">${escapeHtml(agent.name)}</span><span class="ag-id">(${agent.id})</span>`;
        chip.title = agent.role || '';
        grid.appendChild(chip);
      });
    } catch(e) {
      grid.innerHTML = '<div class="empty-hint">⚠️ Runtime non caricato</div>';
    }
  }

  const dockSubs = document.getElementById("dock-subs");
  if (dockSubs) {
    dockSubs.innerHTML = "";
    const parentId = p.type === "main" ? p.id : p.parentId;
    const subs = Object.values(state.projects).filter(x => x.type === "sub" && x.parentId === parentId);
    if (!subs.length) {
      dockSubs.innerHTML = '<div class="empty-hint">— nessuno —</div>';
    } else {
      subs.forEach((s) => {
        const row = document.createElement("div");
        row.className = "sub-row";
        row.innerHTML = `<span class="pi-icon" style="background:${s.color}">${escapeHtml(s.icon || initials(s.name))}</span><span class="pi-name">${escapeHtml(s.name)}</span><span class="sub-actions"><button class="sub-act-btn" data-act="open">⊡</button><button class="sub-act-btn" data-act="switch">↗</button></span>`;
        row.querySelector('[data-act="open"]').addEventListener("click", () => openSubProjectWindow(s.id));
        row.querySelector('[data-act="switch"]').addEventListener("click", () => switchProject(s.id));
        dockSubs.appendChild(row);
      });
    }
  }

  const crName = document.getElementById("cr-name");
  const crAvatar = document.getElementById("cr-avatar");
  const crStatusText = document.getElementById("cr-status-text");
  if (crName) crName.textContent = p.name.toUpperCase();
  if (crAvatar) {
    crAvatar.textContent = p.icon || initials(p.name);
    crAvatar.style.background = p.color;
  }
  if (crStatusText) crStatusText.textContent = `${p.overseer} · ${p.type === "sub" ? "sub-progetto" : "principale"}`;
  
  const chatInput = document.getElementById("chat-input-text");
  if (chatInput) chatInput.placeholder = `Scrivi al Overseer ${p.name.toUpperCase()}…`;
}

function renderChat() {
  const p = getActiveProject();
  const scroll = document.getElementById("chat-scroll");
  if (!scroll) return;
  scroll.innerHTML = "";
  (p.messages || []).forEach((m) => {
    scroll.appendChild(buildMessage(m, p));
  });
  scroll.scrollTop = scroll.scrollHeight;
  updateSelectionBar();
}

function buildMessage(m, project) {
  const wrap = document.createElement("div");
  wrap.className = `chat-msg ${m.role}`;
  wrap.dataset.msgId = m.id;

  const avatarChar = m.role === "user" ? "Tu" : m.role === "overseer" ? (project.icon || initials(project.name)) : "•";
  const avatar = `<div class="cm-avatar">${escapeHtml(avatarChar)}</div>`;
  const meta = [];
  if (m.role === "overseer") meta.push(`<span>${escapeHtml(project.overseer)}</span>`);
  if (m.importedFrom) meta.push(`<span class="cm-imported">⤴ importato da ${escapeHtml(m.importedFrom)}</span>`);
  const metaHtml = meta.length ? `<div class="cm-meta">${meta.join(" · ")}</div>` : "";

  const bubble = `<div class="cm-bubble selectable" data-msg-id="${m.id}">
    ${m.role !== "system" ? `<span class="cm-checkbox">${state.selectedMessageIds.has(m.id) ? "✓" : ""}</span>` : ""}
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
  if (bar) {
    if (n > 0) {
      bar.classList.remove("hidden");
      const selCount = document.getElementById("sel-count");
      if (selCount) selCount.textContent = n;
    } else {
      bar.classList.add("hidden");
    }
  }
}

// ============== CHAT CON BRIDGE REALE E VOCE ==============
async function sendChatMessage() {
  const input = document.getElementById("chat-input-text");
  const text = input.value.trim();
  if (!text) return;
  const p = getActiveProject();
  
  p.messages.push({ id: uid("msg"), role: "user", text: escapeHtml(text), ts: nowISO() });
  input.value = "";
  input.style.height = "auto";
  renderChat();

  try {
    const reply = await Bridge.talk(text);
    p.messages.push({ id: uid("msg"), role: "overseer", text: reply, ts: nowISO() });
    speakResponse(reply);
  } catch (err) {
    console.error(err);
    p.messages.push({ id: uid("msg"), role: "overseer", text: `⚠️ ${err.message}`, ts: nowISO() });
  }
  renderChat();
  saveState();
}

function clearActiveProjectChat() {
  const p = getActiveProject();
  if (!confirm(`Pulire tutta la chat di ${p.name}?`)) return;
  p.messages = [{ id: uid("msg"), role: "overseer", text: `🧠 Chat ripulita.`, ts: nowISO() }];
  state.selectedMessageIds.clear();
  renderChat();
  saveState();
}

function switchProject(id) {
  if (!state.projects[id]) return;
  state.activeProjectId = id;
  state.selectedMessageIds.clear();
  renderAll();
}

// ============== MODAL ==============
function openParallelModal() {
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
    id, name, color, overseer, icon: initials(name), type: "sub",
    parentId: parent.type === "main" ? parent.id : parent.parentId,
    keepers: parent.keepers ? [...parent.keepers] : ["A","O"],
    macrossCode: parent.macrossCode, power: parent.power, messages: [],
  };
  newProj.messages.push({ id: uid("msg"), role: "overseer", text: `🧠 Benvenuto nel progetto parallelo ${name}.`, ts: nowISO() });
  if (state.selectedMessageIds.size > 0) {
    parent.messages.filter(m => state.selectedMessageIds.has(m.id)).forEach(m => {
      newProj.messages.push({ id: uid("msg"), role: m.role, text: m.text, ts: m.ts, importedFrom: parent.name });
    });
  }
  state.projects[id] = newProj;
  state.selectedMessageIds.clear();
  closeParallelModal();
  renderAll();
  openSubProjectWindow(id);
}

function openNewProjectModal() {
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
  const id = uid("proj");
  const newProj = {
    id, name, color, overseer, icon: initials(name), type: "main", parentId: null,
    keepers: ["A", "O"], macrossCode: "MACROSS-A2-AO", power: 80, messages: [],
  };
  newProj.messages.push({ id: uid("msg"), role: "overseer", text: `🧠 Benvenuto nel nuovo progetto ${name}.`, ts: nowISO() });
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
    w = { id: projId, type: "subproject", projectId: projId, x: 200, y: 110, w: 480, h: 520, minimized: false, focused: true, z: ++state.zCounter };
    state.windows[projId] = w;
  } else {
    w.minimized = false; w.focused = true; w.z = ++state.zCounter;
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
    w = { id, type: "macross", projectId: state.activeProjectId, x: 280, y: 110, w: 540, h: 580, minimized: false, focused: true, z: ++state.zCounter };
    state.windows[id] = w;
  } else {
    w.minimized = false; w.focused = true; w.projectId = state.activeProjectId; w.z = ++state.zCounter;
  }
  focusWindow(id);
  renderWindows();
  renderTaskbar();
  saveState();
}

function focusWindow(id) {
  Object.values(state.windows).forEach(w => w.focused = false);
  if (state.windows[id]) { state.windows[id].focused = true; state.windows[id].z = ++state.zCounter; }
}

function minimizeWindow(id) {
  if (state.windows[id]) { state.windows[id].minimized = true; state.windows[id].focused = false; renderWindows(); renderTaskbar(); saveState(); }
}
function closeWindow(id) { delete state.windows[id]; renderWindows(); renderTaskbar(); saveState(); }
function maximizeWindow(id) { /* stub */ }

function renderWindows() {
  const layer = document.getElementById("windows-layer");
  if (!layer) return;
  layer.innerHTML = "";
  const ordered = Object.values(state.windows).filter(w => !w.minimized).sort((a, b) => a.z - b.z);
  ordered.forEach((w) => {
    if (w.type === "subproject") layer.appendChild(buildSubProjectWindow(w));
    else if (w.type === "macross") layer.appendChild(buildMacrossWindow(w));
  });
}

function buildSubProjectWindow(w) {
  const proj = state.projects[w.projectId];
  if (!proj) return document.createElement("div");
  const el = document.createElement("div");
  el.className = "floating-window subproject-window" + (w.focused ? " focused" : "");
  el.style.left = w.x + "px"; el.style.top = w.y + "px"; el.style.width = w.w + "px"; el.style.height = w.h + "px"; el.style.zIndex = w.z;
  el.innerHTML = `<div class="fw-head"><div class="fw-title"><div class="fw-icon">${escapeHtml(proj.icon || initials(proj.name))}</div><div><div class="fw-name">${escapeHtml(proj.name.toUpperCase())}</div></div></div><div class="fw-controls"><button class="fw-ctrl-btn" data-act="minimize">_</button><button class="fw-ctrl-btn" data-act="close">✕</button></div></div><div class="fw-body"><div class="fw-messages">${proj.messages.map(m => `<div class="chat-msg ${m.role}"><div class="cm-bubble">${m.text}</div></div>`).join("")}</div></div><div class="fw-foot"><textarea placeholder="Scrivi..."></textarea><button class="btn-primary" data-act="send">Invia</button></div>`;
  el.querySelector('[data-act="minimize"]').addEventListener("click", () => minimizeWindow(w.id));
  el.querySelector('[data-act="close"]').addEventListener("click", () => closeWindow(w.id));
  const send = el.querySelector('[data-act="send"]');
  const ta = el.querySelector("textarea");
  const doSend = async () => {
    const text = ta.value.trim();
    if (!text) return;
    proj.messages.push({ id: uid("msg"), role: "user", text: escapeHtml(text), ts: nowISO() });
    ta.value = "";
    renderWindows();
    try {
      const reply = await Bridge.talk(text);
      proj.messages.push({ id: uid("msg"), role: "overseer", text: reply, ts: nowISO() });
    } catch(err) {
      proj.messages.push({ id: uid("msg"), role: "overseer", text: `⚠️ ${err.message}`, ts: nowISO() });
    }
    renderWindows();
    saveState();
  };
  send.addEventListener("click", doSend);
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); doSend(); } });
  return el;
}

function buildMacrossWindow(w) {
  const proj = state.projects[w.projectId] || getActiveProject();
  const el = document.createElement("div");
  el.className = "floating-window macross-window" + (w.focused ? " focused" : "");
  el.style.left = w.x + "px"; el.style.top = w.y + "px"; el.style.width = w.w + "px"; el.style.height = w.h + "px"; el.style.zIndex = w.z;
  el.innerHTML = `<div class="fw-head"><div class="fw-title"><div class="fw-icon">◇</div><div><div class="fw-name">MACROSS</div><div style="font-size:10px">progetto ${escapeHtml(proj.name)}</div></div></div><div class="fw-controls"><button class="fw-ctrl-btn" data-act="minimize">_</button><button class="fw-ctrl-btn" data-act="close">✕</button></div></div><div class="fw-body"><div id="macross-mount-${w.id}" style="width:100%;height:100%"></div></div>`;
  el.querySelector('[data-act="minimize"]').addEventListener("click", () => minimizeWindow(w.id));
  el.querySelector('[data-act="close"]').addEventListener("click", () => closeWindow(w.id));
  setTimeout(() => {
    const mount = el.querySelector(`#macross-mount-${w.id}`);
    if (mount && window.MacrossWidget) window.MacrossWidget.mount(mount, proj);
  }, 10);
  return el;
}

function renderTaskbar() {
  const tb = document.getElementById("tb-items");
  if (!tb) return;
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
    const label = w.type === "macross" ? `◇ MACROSS` : `⊡ ${proj.name}`;
    item.innerHTML = `<span class="tb-dot"></span><span>${escapeHtml(label)}${w.minimized ? " (min)" : ""}</span><span class="tb-close">✕</span>`;
    item.addEventListener("click", (e) => {
      if (e.target.classList.contains("tb-close")) {
        e.stopPropagation();
        closeWindow(w.id);
        return;
      }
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