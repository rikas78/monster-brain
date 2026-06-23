/* =========================================================
   SIM IS REAL · monster-extra.js
   Aggiunte: pannello agenti, MACROSS dinamico, sliders,
   mode buttons (auto/deep/brainstorm), dropzone multimodale,
   cancellazione progetto, BB-1 robot panel.
   ========================================================= */

(function () {
  const API = (typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:')
    ? window.location.origin : null;

  // Stato in-memory locale al modulo
  let CATALOG = []; // [{id,name,icon,description,kind}]
  let lastAuto = null; // metadata ultima risposta auto-overseer

  // ============ utilities ============
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }
  function getActiveProject() {
    const id = window.__state?.activeProjectId || (window.__getState && window.__getState().activeProjectId);
    return window.__state?.projects?.[id] || (window.__getState && window.__getState().projects?.[id]);
  }

  // ============ catalogo agenti (dal backend) ============
  async function loadCatalog() {
    if (!API) return [];
    try {
      const res = await fetch(`${API}/api/agents/list`);
      const data = await res.json();
      CATALOG = data.agents || [];
      return CATALOG;
    } catch (e) { console.warn('catalog load failed', e); return []; }
  }

  // ============ MACROSS DINAMICO SVG ============
  const LETTERS = {
    analytica:'A', spark:'S', wildshift:'W', growflow:'G',
    calmmind:'C', orderly:'O', empathos:'E',
    evoker_cad:'eC', evoker_media:'eM', evoker_photo:'eP', evoker_audio:'eA', evoker_rover:'eR'
  };
  function buildMacrossCode(activeAgents) {
    const parts = activeAgents.map(a => LETTERS[a]).filter(Boolean);
    return parts.length ? ('MACROSS-' + parts.join('-')) : 'MACROSS-O';
  }
  function renderMacrossSvg(activeAgents) {
    const wrap = $('#macross-svg-wrap');
    const codeEl = $('#mm-code');
    if (!wrap) return;
    const agents = activeAgents.length ? activeAgents : ['overseer'];
    const code = buildMacrossCode(agents);
    if (codeEl) codeEl.textContent = code;

    const W = 260, H = 110;
    const cx = W / 2, cy = H / 2;
    const R = Math.min(38, 18 + agents.length * 3);
    const N = agents.length;
    const angles = agents.map((_, i) => (Math.PI * 2 * i) / N - Math.PI / 2);

    const nodes = agents.map((a, i) => {
      const x = cx + Math.cos(angles[i]) * R;
      const y = cy + Math.sin(angles[i]) * R;
      const info = CATALOG.find(c => c.id === a) || { name: a, icon: '?', kind: 'keeper' };
      const fill = info.kind === 'evoker' ? '#ff8c3a' : '#3a7bff';
      return { x, y, name: info.name, icon: info.icon, fill, id: a };
    });

    let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
    // central core
    svg += `<circle cx="${cx}" cy="${cy}" r="6" fill="#02030a" stroke="var(--accent)" stroke-width="1.5"/>`;
    // links from center to each node
    for (const n of nodes) {
      svg += `<line class="mg-link" x1="${cx}" y1="${cy}" x2="${n.x}" y2="${n.y}" stroke="${n.fill}" />`;
    }
    // nodes
    for (const n of nodes) {
      svg += `<g class="mg-node" data-agent-id="${n.id}">`
        + `<circle cx="${n.x}" cy="${n.y}" r="9" fill="${n.fill}" opacity="0.9"/>`
        + `<text x="${n.x}" y="${n.y + 3}" text-anchor="middle" font-size="9" fill="#02030a" font-family="sans-serif">${n.icon || '?'}</text>`
        + `</g>`;
    }
    svg += `</svg>`;
    wrap.innerHTML = svg;
  }

  // ============ AGENTS DOCK GRID ============
  function renderAgentsGrid() {
    const grid = $('#agents-grid');
    const p = getActiveProject();
    if (!grid || !p) return;
    const active = new Set(p.activeAgents || []);
    grid.innerHTML = '';
    CATALOG.forEach(a => {
      const chip = document.createElement('div');
      chip.className = 'agent-chip' + (active.has(a.id) ? ' active' : '') + ' kind-' + a.kind;
      chip.setAttribute('data-testid', `agent-chip-${a.id}`);
      chip.title = a.description;
      chip.innerHTML = `
        <span class="ac-dot"></span>
        <div class="ac-row"><span class="ac-icon">${a.icon}</span><span class="ac-name">${a.name}</span></div>
        <span class="ac-kind">${a.kind}</span>`;
      chip.addEventListener('click', () => {
        if (active.has(a.id)) { active.delete(a.id); }
        else { active.add(a.id); }
        p.activeAgents = Array.from(active);
        renderAgentsGrid();
        renderMacrossSvg(p.activeAgents);
        window.__saveState?.();
      });
      grid.appendChild(chip);
    });
    renderMacrossSvg(p.activeAgents || []);
  }

  // ============ AGENTS FULL PANEL (engine tab) ============
  window.__renderAgentsTab = function (container) {
    const p = getActiveProject();
    if (!container || !p) return;
    const active = new Set(p.activeAgents || []);
    container.innerHTML = `
      <div class="eng-toolbar">
        <span style="color:var(--muted);font-size:11px">${active.size}/${CATALOG.length} agenti attivi sul progetto <b>${p.name}</b></span>
        <div style="flex:1"></div>
        <button class="dock-btn" id="agents-all">Tutti</button>
        <button class="dock-btn" id="agents-none">Nessuno</button>
      </div>
      <div class="agents-full-list" data-testid="agents-full-list">
        ${CATALOG.map(a => `
          <div class="agent-card" data-testid="agent-card-${a.id}">
            <div class="ag-icon">${a.icon}</div>
            <div class="ag-info">
              <div class="ag-name">${a.name}</div>
              <div class="ag-kind ${a.kind}">${a.kind}</div>
              <div class="ag-desc">${a.description}</div>
            </div>
            <div class="toggle-sw ${active.has(a.id) ? 'on' : ''}" data-agent-id="${a.id}" data-testid="agent-toggle-${a.id}"></div>
          </div>`).join('')}
      </div>`;
    container.querySelectorAll('.toggle-sw[data-agent-id]').forEach(sw => {
      sw.addEventListener('click', () => {
        const aid = sw.dataset.agentId;
        if (active.has(aid)) { active.delete(aid); sw.classList.remove('on'); }
        else { active.add(aid); sw.classList.add('on'); }
        p.activeAgents = Array.from(active);
        renderAgentsGrid();
        renderMacrossSvg(p.activeAgents);
        window.__saveState?.();
      });
    });
    container.querySelector('#agents-all')?.addEventListener('click', () => {
      p.activeAgents = CATALOG.map(a => a.id);
      window.__renderAgentsTab(container);
      renderAgentsGrid();
      window.__saveState?.();
    });
    container.querySelector('#agents-none')?.addEventListener('click', () => {
      p.activeAgents = [];
      window.__renderAgentsTab(container);
      renderAgentsGrid();
      window.__saveState?.();
    });
  };

  // ============ SPIDER PANEL (engine tab) ============
  window.__renderSpiderTab = async function (container) {
    let allowed = [];
    try {
      const r = await fetch(`${API}/api/spider/whitelist`);
      const d = await r.json();
      allowed = d.allowed || [];
    } catch {}
    container.innerHTML = `
      <div class="spider-cmd-row">
        <select id="spider-cmd" data-testid="spider-cmd">
          ${allowed.map(c => `<option value="${c}">${c}</option>`).join('')}
        </select>
        <input id="spider-args" placeholder="argomenti (es. -la)" data-testid="spider-args" />
        <button class="btn-primary" id="spider-run" data-testid="spider-run">▶ Esegui</button>
      </div>
      <div style="padding:8px 14px;color:var(--muted);font-size:10px;background:var(--panel-deep);border-bottom:1px solid var(--panel-border-soft)">
        🕷 Spider esegue solo comandi sicuri in whitelist (no rm/mv/dd/curl). Output max 8KB. Timeout 10s.
      </div>
      <pre id="spider-out" class="spider-output" data-testid="spider-out">Pronto.</pre>`;
    container.querySelector('#spider-run').addEventListener('click', async () => {
      const cmd = container.querySelector('#spider-cmd').value;
      const argsRaw = container.querySelector('#spider-args').value.trim();
      const args = argsRaw ? argsRaw.split(/\s+/) : [];
      const out = container.querySelector('#spider-out');
      out.classList.remove('err');
      out.textContent = '⏳ esecuzione…';
      try {
        const res = await fetch(`${API}/api/spider/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command: cmd, args }),
        });
        const data = await res.json();
        if (!res.ok) {
          out.classList.add('err');
          out.textContent = '✗ ' + (data.detail || JSON.stringify(data));
        } else {
          out.textContent = `$ ${data.command} ${args.join(' ')}\n[exit ${data.code}]\n${data.stdout}\n${data.stderr ? '\n--stderr--\n' + data.stderr : ''}`;
        }
      } catch (err) {
        out.classList.add('err');
        out.textContent = '✗ ' + err.message;
      }
    });
  };

  // ============ MODE BUTTONS (auto / deep / brainstorm) ============
  function updateModeUI() {
    const s = window.__state || {};
    const modes = s.modes || {};
    const btn = id => document.getElementById(id);
    btn('mode-auto')?.classList.toggle('active', modes.autoOverseer);
    btn('mode-deep')?.classList.toggle('active', modes.deepThink);
    btn('mode-brain')?.classList.toggle('active', modes.brainstorm);
    const status = btn('mode-status');
    if (status) {
      const list = [];
      if (modes.autoOverseer) list.push('Auto');
      if (modes.deepThink) list.push('Deep');
      if (modes.brainstorm) list.push('Brainstorm');
      status.textContent = 'Modalità: ' + (list.join(' · ') || 'Manuale');
    }
  }
  function wireModes() {
    const s = window.__state;
    if (!s) return;
    document.getElementById('mode-auto')?.addEventListener('click', () => {
      // Radio-like: cliccando AUTO mentre già attivo, non lo si disattiva
      if (s.modes.autoOverseer) return;
      s.modes.autoOverseer = true;
      updateModeUI();
      window.__saveState?.();
    });
    document.getElementById('mode-deep')?.addEventListener('click', () => {
      s.modes.deepThink = !s.modes.deepThink;
      updateModeUI();
      window.__saveState?.();
    });
    document.getElementById('mode-brain')?.addEventListener('click', () => {
      s.modes.brainstorm = !s.modes.brainstorm;
      updateModeUI();
      if (s.modes.brainstorm) startBrainstorm(); else stopBrainstorm();
      window.__saveState?.();
    });
    updateModeUI();
  }

  // ============ INTENSITY SLIDERS ============
  function wireSliders() {
    const s = window.__state;
    if (!s) return;
    const keys = ['creativity', 'code', 'logic', 'aesthetics'];
    keys.forEach(k => {
      const inp = document.getElementById(`int-${k}`);
      const val = document.getElementById(`int-${k}-val`);
      if (!inp) return;
      const cur = (s.intensity || {})[k] ?? 50;
      inp.value = cur; if (val) val.textContent = cur;
      inp.addEventListener('input', () => {
        s.intensity = s.intensity || {};
        s.intensity[k] = +inp.value;
        if (val) val.textContent = inp.value;
      });
      inp.addEventListener('change', () => window.__saveState?.());
    });
  }

  // ============ DROPZONE MULTIMODALE ============
  let pendingAttachments = []; // [{file, base64, mime, name}]

  function renderAttachmentsBar() {
    const bar = document.getElementById('attachments-bar');
    if (!bar) return;
    if (!pendingAttachments.length) { bar.innerHTML = ''; return; }
    bar.innerHTML = pendingAttachments.map((a, i) =>
      `<span class="att-chip" data-testid="att-chip-${i}">
         📎 ${a.name} (${(a.size/1024).toFixed(1)}KB)
         <button class="att-rm" data-att-rm="${i}">×</button>
       </span>`
    ).join('');
    bar.querySelectorAll('[data-att-rm]').forEach(b => {
      b.addEventListener('click', () => {
        pendingAttachments.splice(+b.dataset.attRm, 1);
        renderAttachmentsBar();
      });
    });
  }

  async function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  async function acceptFiles(files) {
    for (const f of files) {
      if (f.size > 8 * 1024 * 1024) { alert(`File troppo grande (${f.name}): max 8MB`); continue; }
      const b64 = await fileToBase64(f);
      pendingAttachments.push({ name: f.name, mime: f.type || 'application/octet-stream', base64: b64, size: f.size });
    }
    renderAttachmentsBar();
  }

  function wireDropzone() {
    const dz = document.getElementById('chat-dropzone');
    const overlay = document.getElementById('dropzone-overlay');
    if (!dz) return;
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation();
      overlay?.classList.add('active');
    }));
    ['dragleave', 'dragend', 'drop'].forEach(ev => dz.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation();
      if (ev === 'drop') {
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length) acceptFiles(files);
      }
      if (ev !== 'dragleave' || !dz.contains(e.relatedTarget)) overlay?.classList.remove('active');
    }));
    // Anche click sul bottone 📎 esistente
    const hidden = document.createElement('input');
    hidden.type = 'file';
    hidden.multiple = true;
    hidden.accept = 'image/*,application/pdf,text/*,.md,.json,.csv,audio/*,video/*';
    hidden.style.display = 'none';
    document.body.appendChild(hidden);
    hidden.addEventListener('change', () => acceptFiles(Array.from(hidden.files || [])));
    window.__openFilePicker = () => hidden.click();
  }

  // Hook nel send chat: se ci sono attachments, invia via vision endpoint
  window.__processAttachmentsBeforeSend = async function (userText, projectName, sessionId) {
    if (!pendingAttachments.length) return null;
    const out = [];
    for (const a of pendingAttachments) {
      try {
        // Solo per immagini facciamo vision; per testo aggiungiamo come blocco testo
        if (a.mime.startsWith('image/') || a.mime === 'application/pdf') {
          const res = await fetch(`${API}/api/agent/vision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agent_id: 'overseer',
              message: userText || `Descrivi cosa vedi in ${a.name}.`,
              file_base64: a.base64,
              mime_type: a.mime,
              session_id: sessionId,
              project_name: projectName,
            }),
          });
          const data = await res.json();
          out.push({ file: a.name, output: data.output || data.detail || '(no output)' });
        } else {
          // Allega come blocco testo
          const text = atob(a.base64.split(',', 2)[1] || '').slice(0, 4000);
          out.push({ file: a.name, output: `(allegato testo)\n${text}` });
        }
      } catch (e) {
        out.push({ file: a.name, output: '⚠️ errore vision: ' + e.message });
      }
    }
    pendingAttachments = [];
    renderAttachmentsBar();
    return out;
  };

  // ============ BRAINSTORMING MODE ============
  let bsRec = null;
  let bsActive = false;
  let bsSilenceTimer = null;

  function setBsStatus(text, kind) {
    $('#bs-status').textContent = text;
    const orb = $('#bs-orb');
    if (!orb) return;
    orb.classList.remove('listening', 'thinking');
    if (kind === 'listening') orb.classList.add('listening');
    if (kind === 'thinking') orb.classList.add('thinking');
  }

  function startBrainstorm() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert('Riconoscimento vocale non supportato in questo browser'); window.__state.modes.brainstorm = false; updateModeUI(); return; }
    $('#brainstorm-overlay')?.classList.add('active');
    bsActive = true;
    listenLoop();
  }

  function stopBrainstorm() {
    bsActive = false;
    if (bsRec) { try { bsRec.stop(); } catch {} bsRec = null; }
    if (bsSilenceTimer) { clearTimeout(bsSilenceTimer); bsSilenceTimer = null; }
    try { window.speechSynthesis.cancel(); } catch {}
    $('#brainstorm-overlay')?.classList.remove('active');
  }

  function speak(text, onEnd) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.slice(0, 800));
      u.lang = 'it-IT';
      const voices = window.speechSynthesis.getVoices();
      const it = voices.find(v => v.lang && v.lang.startsWith('it'));
      if (it) u.voice = it;
      u.onend = () => onEnd && onEnd();
      window.speechSynthesis.speak(u);
    } catch { onEnd && onEnd(); }
  }

  async function listenLoop() {
    if (!bsActive) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    bsRec = new SR();
    bsRec.lang = 'it-IT';
    bsRec.interimResults = true;
    bsRec.continuous = false;
    setBsStatus('🎤 In ascolto…', 'listening');
    $('#bs-transcript').textContent = '';
    let finalText = '';

    bsRec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + ' ';
        else interim += r[0].transcript;
      }
      $('#bs-transcript').textContent = finalText + interim;
      // Reset timer di silenzio
      if (bsSilenceTimer) clearTimeout(bsSilenceTimer);
      bsSilenceTimer = setTimeout(() => { try { bsRec.stop(); } catch {} }, 1500);
    };
    bsRec.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        $('#bs-transcript').textContent = '✗ ' + e.error;
      }
    };
    bsRec.onend = async () => {
      const text = (finalText || $('#bs-transcript').textContent || '').trim();
      if (!bsActive) return;
      if (!text || text.length < 2) { listenLoop(); return; }
      setBsStatus('🧠 Sto pensando…', 'thinking');
      try {
        const p = getActiveProject();
        const res = await fetch(`${API}/api/agent/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent_id: 'overseer',
            message: text,
            session_id: p?.sessionId,
            project_name: p?.name,
            deep_think: window.__state?.modes?.deepThink || false,
            intensity: window.__state?.intensity,
          }),
        });
        const data = await res.json();
        const out = (data.output || '').replace(/[*_`#]/g, '');
        $('#bs-response').innerHTML = `<b>Tu:</b> ${text}<br><br><b>AI:</b> ${out}`;
        setBsStatus('🔊 Sto parlando…', 'thinking');
        speak(out, () => { if (bsActive) listenLoop(); });
      } catch (e) {
        $('#bs-response').textContent = '⚠️ ' + e.message;
        setTimeout(listenLoop, 1000);
      }
    };
    try { bsRec.start(); } catch (err) { setTimeout(listenLoop, 600); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('#bs-exit')?.addEventListener('click', () => {
      if (window.__state) { window.__state.modes.brainstorm = false; updateModeUI(); }
      stopBrainstorm();
    });
  });

  // ============ AUTO OVERSEER call wrapper ============
  window.__callAutoOverseer = async function (text, project) {
    const res = await fetch(`${API}/api/agent/overseer/auto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        session_id: project?.sessionId,
        project_name: project?.name,
        enabled_agents: project?.activeAgents,
        deep_think: window.__state?.modes?.deepThink || false,
        intensity: window.__state?.intensity,
      }),
    });
    if (!res.ok) throw new Error('auto-overseer-failed');
    const data = await res.json();
    lastAuto = data;
    // Aggiorna MACROSS svg in base agli agenti scelti dall'AI
    renderMacrossSvg(data.agents_chosen);
    return data;
  };

  window.__getLastAutoMeta = () => lastAuto;

  // ============ CANCELLA PROGETTO ============
  window.__deleteProject = function (projectId) {
    const s = window.__state;
    if (!s || !s.projects[projectId]) return;
    const p = s.projects[projectId];
    if (p.type === 'main' && Object.values(s.projects).filter(x => x.type === 'main').length === 1) {
      alert('Non puoi cancellare l\'ultimo progetto principale.');
      return;
    }
    if (!confirm(`Cancellare il progetto "${p.name}" e tutti i suoi messaggi?`)) return;
    // Rimuovi anche sub-progetti collegati
    const ids = [projectId];
    Object.values(s.projects).forEach(x => { if (x.parentId === projectId) ids.push(x.id); });
    ids.forEach(id => {
      delete s.projects[id];
      // chiudi finestre collegate
      Object.keys(s.windows).forEach(wid => {
        if (s.windows[wid]?.projectId === id) delete s.windows[wid];
      });
    });
    if (s.activeProjectId === projectId) {
      s.activeProjectId = Object.keys(s.projects).find(id => s.projects[id].type === 'main') || Object.keys(s.projects)[0];
    }
    window.__renderAll?.();
    window.__saveState?.();
  };

  // ============ BB-1 ROBOT PANEL ============
  let bb1Frames = []; // ultimo frame base64
  let bb1Status = { connected: false, mode: 'idle', last: null };

  async function bb1Refresh() {
    try {
      const r = await fetch(`${API}/api/bb1/state`);
      if (r.ok) bb1Status = await r.json();
    } catch {}
  }

  window.__renderBB1Tab = async function (container) {
    await bb1Refresh();
    container.innerHTML = `
      <div class="eng-toolbar">
        <span style="color:var(--muted);font-size:11px">
          🤖 <b>BB-1</b> · stato: <span id="bb1-state-text" style="color:${bb1Status.connected ? '#6aff9a' : '#ff6a6a'}">${bb1Status.connected ? 'CONNESSO' : 'OFFLINE'}</span>
          · modalità: <b id="bb1-mode-text">${bb1Status.mode || 'idle'}</b>
        </span>
        <div style="flex:1"></div>
        <button class="dock-btn" id="bb1-refresh" data-testid="bb1-refresh">↻</button>
      </div>
      <div style="padding:12px">
        <div style="display:grid;grid-template-columns:1fr 280px;gap:12px">
          <div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);margin-bottom:6px">Camera feed</div>
            <div id="bb1-camera-wrap" style="background:#02030a;border:1px solid var(--panel-border-soft);border-radius:6px;min-height:200px;display:flex;align-items:center;justify-content:center;overflow:hidden">
              <img id="bb1-camera-img" alt="camera feed" style="max-width:100%;display:none"/>
              <div id="bb1-no-frame" style="color:var(--muted);font-family:'JetBrains Mono',monospace;font-size:11px">— in attesa di frame —</div>
            </div>
            <div id="bb1-ai-decision" style="margin-top:8px;font-size:11px;color:var(--fg-soft);font-family:'JetBrains Mono',monospace;padding:8px;background:var(--panel-deep);border-radius:6px">
              AI: idle
            </div>
          </div>
          <div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);margin-bottom:6px">Controlli</div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:12px">
              <div></div>
              <button class="dock-btn" data-bb1-cmd='{"action":"forward","speed":40}' data-testid="bb1-forward">▲</button>
              <div></div>
              <button class="dock-btn" data-bb1-cmd='{"action":"left","angle":-25}' data-testid="bb1-left">◀</button>
              <button class="dock-btn dock-btn-primary" data-bb1-cmd='{"action":"stop"}' data-testid="bb1-stop">■</button>
              <button class="dock-btn" data-bb1-cmd='{"action":"right","angle":25}' data-testid="bb1-right">▶</button>
              <div></div>
              <button class="dock-btn" data-bb1-cmd='{"action":"backward","speed":-30}' data-testid="bb1-backward">▼</button>
              <div></div>
            </div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted);margin:8px 0">Modalità AI</div>
            <div style="display:flex;flex-direction:column;gap:6px">
              <button class="dock-btn" data-bb1-mode="idle" data-testid="bb1-mode-idle">🛑 Idle</button>
              <button class="dock-btn" data-bb1-mode="follow_me" data-testid="bb1-mode-follow">👤 Follow-me</button>
              <button class="dock-btn" data-bb1-mode="explore" data-testid="bb1-mode-explore">🌐 Esplora (evita ostacoli)</button>
              <button class="dock-btn" data-bb1-mode="patrol" data-testid="bb1-mode-patrol">🛡 Patrol</button>
            </div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:9px;color:var(--muted);margin-top:12px;padding-top:8px;border-top:1px dashed var(--panel-border-soft);line-height:1.5">
              <b>Setup Raspberry:</b><br>
              <code style="background:var(--panel-deep);padding:2px 4px;border-radius:3px">scp bb1_client.py pi@raspberry:~</code><br>
              Vedi /api/bb1/client per il codice client.
            </div>
          </div>
        </div>
      </div>`;

    container.querySelector('#bb1-refresh')?.addEventListener('click', () => window.__renderBB1Tab(container));

    container.querySelectorAll('[data-bb1-cmd]').forEach(b => {
      b.addEventListener('click', async () => {
        const cmd = JSON.parse(b.dataset.bb1Cmd);
        try {
          await fetch(`${API}/api/bb1/command`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cmd),
          });
        } catch (e) { alert('BB-1 offline: ' + e.message); }
      });
    });

    container.querySelectorAll('[data-bb1-mode]').forEach(b => {
      b.addEventListener('click', async () => {
        const mode = b.dataset.bb1Mode;
        try {
          await fetch(`${API}/api/bb1/mode`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode }),
          });
          container.querySelector('#bb1-mode-text').textContent = mode;
        } catch (e) { alert('BB-1 offline'); }
      });
    });

    // Poll del frame ogni 1s
    if (window.__bb1Poll) clearInterval(window.__bb1Poll);
    window.__bb1Poll = setInterval(async () => {
      try {
        const r = await fetch(`${API}/api/bb1/state`);
        if (!r.ok) return;
        const st = await r.json();
        const cText = container.querySelector('#bb1-state-text');
        const mText = container.querySelector('#bb1-mode-text');
        const aiText = container.querySelector('#bb1-ai-decision');
        if (cText) { cText.textContent = st.connected ? 'CONNESSO' : 'OFFLINE'; cText.style.color = st.connected ? '#6aff9a' : '#ff6a6a'; }
        if (mText) mText.textContent = st.mode;
        if (aiText && st.last_ai_decision) aiText.textContent = 'AI: ' + JSON.stringify(st.last_ai_decision);
        if (st.last_frame_b64) {
          const img = container.querySelector('#bb1-camera-img');
          const nf = container.querySelector('#bb1-no-frame');
          if (img) { img.src = `data:image/jpeg;base64,${st.last_frame_b64}`; img.style.display = 'block'; }
          if (nf) nf.style.display = 'none';
        }
      } catch {}
    }, 1500);
  };

  // ============ BOOT ============
  async function boot() {
    // Aspetta che app.js abbia popolato state.projects
    let tries = 0;
    while (tries < 50) {
      if (window.__state && Object.keys(window.__state.projects || {}).length > 0) break;
      await new Promise(r => setTimeout(r, 100));
      tries++;
    }
    if (!window.__state) { setTimeout(boot, 300); return; }

    await loadCatalog();
    // Assicurati che ogni progetto abbia activeAgents popolato
    Object.values(window.__state.projects || {}).forEach(p => {
      if (!Array.isArray(p.activeAgents) || p.activeAgents.length === 0) {
        p.activeAgents = CATALOG.map(a => a.id);
      }
    });
    renderAgentsGrid();
    renderMacrossSvg(getActiveProject()?.activeAgents || []);
    wireModes();
    wireSliders();
    wireDropzone();

    // Hook switchProject to re-render
    const orig = window.__renderAll;
    window.__renderAll = function () {
      try { orig?.(); } catch {}
      renderAgentsGrid();
      renderMacrossSvg(getActiveProject()?.activeAgents || []);
    };

    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.getVoices(); } catch {}
      window.speechSynthesis.onvoiceschanged = () => { try { window.speechSynthesis.getVoices(); } catch {} };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
