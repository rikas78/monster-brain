/* =====================================================
   SIM IS REAL · ui-enhancer.js
   - Microfono (Speech-to-Text · it-IT)
   - Text-to-Speech automatico delle risposte Overseer (toggle)
   - Upload file → invio testo al Keeper Analytica
   - MACROSS compile (es. MACROSS-A-S-G + input opzionale)
   - Popolamento dinamico della griglia AGENTS ATTIVI
   ===================================================== */

(function () {
  const log = (...a) => console.log('%c[UI-Enhancer]', 'color:#3a7bff', ...a);

  async function waitFor(condition, timeout = 8000) {
    const start = Date.now();
    while (!condition() && Date.now() - start < timeout) {
      await new Promise(r => setTimeout(r, 100));
    }
    return condition();
  }

  function escapeText(s) {
    return String(s == null ? '' : s)
      .replace(/[*_`#>]/g, '')
      .replace(/[📊💡🌀🌱💬🧘📋📐🎬📸🎵🤖🧠🔷📚📖◇⚠️✅]/g, '')
      .trim();
  }

  // ============ MIC ============
  function addMicButton() {
    const wrap = document.querySelector('.chat-input-wrap');
    if (!wrap || document.getElementById('mb-mic')) return;
    const actions = wrap.querySelector('.chat-input-actions');
    if (!actions) return;

    const mic = document.createElement('button');
    mic.id = 'mb-mic';
    mic.className = 'mb-mic-btn';
    mic.title = 'Detta col microfono (it-IT)';
    mic.setAttribute('data-testid', 'mic-btn');
    mic.textContent = '🎤';
    let rec = null;
    let recording = false;

    mic.onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { alert('Microfono non supportato dal browser. Usa Chrome o Safari.'); return; }
      if (recording && rec) { try { rec.stop(); } catch {} return; }

      rec = new SR();
      rec.lang = 'it-IT';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recording = true;
      mic.classList.add('recording');

      rec.onresult = (e) => {
        const text = e.results[0][0].transcript;
        const inp = document.getElementById('chat-input-text');
        if (inp) { inp.value = text; inp.focus(); }
      };
      rec.onerror = (e) => {
        log('mic error:', e.error);
        if (e.error === 'not-allowed') alert('Permesso microfono negato. Abilita il microfono in alto a destra nella barra dell\'URL.');
      };
      rec.onend = () => { recording = false; mic.classList.remove('recording'); rec = null; };
      try { rec.start(); } catch (err) { log('rec.start err', err); recording = false; mic.classList.remove('recording'); }
    };

    actions.appendChild(mic);
    log('🎤 mic button mounted');
  }

  // ============ FILE UPLOAD ============
  function addFileButton() {
    const wrap = document.querySelector('.chat-input-wrap');
    if (!wrap || document.getElementById('mb-file-btn')) return;
    const actions = wrap.querySelector('.chat-input-actions');
    if (!actions) return;

    const hidden = document.createElement('input');
    hidden.type = 'file';
    hidden.accept = '.txt,.md,.json,.csv,.js,.html,.css,.py,.ts,.tsx,.jsx';
    hidden.multiple = true;
    hidden.style.display = 'none';
    hidden.id = 'mb-file-hidden';

    const btn = document.createElement('button');
    btn.id = 'mb-file-btn';
    btn.className = 'mb-file-btn';
    btn.title = 'Allega file (txt/md/json/csv/codice)';
    btn.setAttribute('data-testid', 'file-btn');
    btn.textContent = '📎';
    btn.onclick = () => hidden.click();

    hidden.onchange = async (e) => {
      const files = Array.from(e.target.files);
      if (!files.length) return;
      const adapter = window._UIAdapter;
      if (!adapter) { alert('Runtime non pronto'); return; }
      btn.disabled = true; btn.textContent = '⏳';
      try {
        for (const f of files) {
          const content = await f.text();
          const msg = `Analizza questo file "${f.name}" (${f.type || 'text'}):\n\n${content.slice(0, 4000)}`;
          const out = await adapter.runKeeper('analytica', { message: msg, filename: f.name });
          if (window.__mb_appendOverseerMessage) window.__mb_appendOverseerMessage(out.output || String(out));
        }
      } catch (err) {
        alert('Errore file: ' + err.message);
      } finally {
        btn.disabled = false; btn.textContent = '📎';
        hidden.value = '';
      }
    };

    actions.insertBefore(btn, actions.firstChild);
    document.body.appendChild(hidden);
    log('📎 file button mounted');
  }

  // ============ TTS (toggle) ============
  let ttsEnabled = false;
  let lastReadTs = 0;

  function addTtsButton() {
    const wrap = document.querySelector('.chat-input-wrap');
    if (!wrap || document.getElementById('mb-tts')) return;
    const actions = wrap.querySelector('.chat-input-actions');
    if (!actions) return;

    const btn = document.createElement('button');
    btn.id = 'mb-tts';
    btn.className = 'mb-tts-btn';
    btn.setAttribute('data-testid', 'tts-btn');
    btn.textContent = '🔇 TTS';
    btn.title = 'Attiva/disattiva lettura vocale risposte';
    btn.onclick = () => {
      ttsEnabled = !ttsEnabled;
      btn.textContent = ttsEnabled ? '🔊 TTS' : '🔇 TTS';
      btn.classList.toggle('active', ttsEnabled);
      if (!ttsEnabled) try { window.speechSynthesis.cancel(); } catch {}
    };
    actions.appendChild(btn);
    log('🔊 tts toggle mounted');
  }

  function speak(text) {
    if (!ttsEnabled) return;
    if (!('speechSynthesis' in window)) return;
    const clean = escapeText(text);
    if (!clean || clean.length < 4) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean.slice(0, 800));
      u.lang = 'it-IT';
      u.rate = 1.0;
      u.pitch = 1.0;
      // Prova a usare voce italiana se disponibile
      const voices = window.speechSynthesis.getVoices();
      const it = voices.find(v => v.lang && v.lang.startsWith('it'));
      if (it) u.voice = it;
      window.speechSynthesis.speak(u);
    } catch (err) { log('tts err', err); }
  }

  function observeChatForTts() {
    const target = document.getElementById('chat-scroll');
    if (!target) return;
    const obs = new MutationObserver((muts) => {
      if (!ttsEnabled) return;
      const now = Date.now();
      if (now - lastReadTs < 300) return;
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          // Bubble dell'Overseer: <div class="chat-msg overseer">…<div class="cm-content">…</div></div>
          const overseerEl = node.classList?.contains('overseer') && node.classList.contains('chat-msg')
            ? node
            : node.querySelector?.('.chat-msg.overseer');
          if (overseerEl) {
            const body = overseerEl.querySelector('.cm-content') || overseerEl;
            const text = body.textContent;
            if (text && text.length > 6) { lastReadTs = now; speak(text); }
          }
        }
      }
    });
    obs.observe(target, { childList: true, subtree: true });
    log('👂 TTS observer attached on #chat-scroll');
  }

  // ============ MACROSS COMPILE ============
  function wireMacrossCompile() {
    const runBtn = document.getElementById('mm-compile-run');
    const codeInp = document.getElementById('mm-compile-input');
    const inp2 = document.getElementById('mm-compile-input2');
    if (!runBtn || !codeInp || runBtn.dataset.wired) return;
    runBtn.dataset.wired = '1';

    async function run() {
      const code = codeInp.value.trim() || 'MACROSS-A-S-G';
      const txt = (inp2 && inp2.value.trim()) || 'Idea di partenza';
      const adapter = window._UIAdapter;
      if (!adapter) { alert('Runtime non pronto'); return; }

      runBtn.disabled = true;
      const prev = runBtn.textContent;
      runBtn.textContent = '⏳';
      try {
        const result = await adapter.runMacross(code, { input: txt, message: txt });
        const cardBody = runBtn.closest('.card-body');
        let panel = cardBody.querySelector('.mm-pipeline-result');
        if (!panel) {
          panel = document.createElement('div');
          panel.className = 'mm-pipeline-result';
          panel.setAttribute('data-testid', 'mm-pipeline-result');
          cardBody.appendChild(panel);
        }
        const steps = (result?.steps || []).map(s =>
          `<div class="mp-step"><div class="mp-agent">▸ ${s.agent}</div><div>${(s.output||'').replace(/</g,'&lt;').replace(/\n/g,'<br>')}</div></div>`
        ).join('');
        panel.innerHTML = `
          <div class="mp-agent">⚡ Pipeline: ${(result?.pipeline||[]).join(' → ') || '∅'}</div>
          ${steps || '<i>nessun output</i>'}
        `;
        // Aggiorna il codice "ufficiale"
        const codeEl = document.getElementById('mm-code');
        if (codeEl) codeEl.textContent = code.toUpperCase();
        // Aggiungi anche un messaggio nella chat principale per visibilità
        if (window.__mb_appendOverseerMessage) {
          window.__mb_appendOverseerMessage(`◇ **MACROSS ${code.toUpperCase()}** completato\n\n${result?.output || ''}`);
        }
        if (ttsEnabled) speak(result?.output || '');
      } catch (err) {
        alert('Errore MACROSS: ' + err.message);
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = prev;
      }
    }

    runBtn.addEventListener('click', run);
    codeInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    if (inp2) inp2.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    log('◇ MACROSS compile wired');
  }

  // ============ HOOK: aggiungi un messaggio Overseer dalla chat ============
  // Espone un helper minimale per inserire risposte agenti nella chat principale.
  function setupAppendHelper() {
    if (window.__mb_appendOverseerMessage) return;
    window.__mb_appendOverseerMessage = function (text) {
      try {
        const scroll = document.getElementById('chat-scroll');
        if (!scroll) return;
        const wrap = document.createElement('div');
        wrap.className = 'chat-msg overseer';
        wrap.setAttribute('data-testid', 'msg-overseer-enhancer');
        const safe = String(text)
          .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
          .replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')
          .replace(/`([^`\n]+)`/g, '<code>$1</code>')
          .replace(/\n/g,'<br>');
        wrap.innerHTML = `
          <div class="cm-avatar">⚡</div>
          <div class="cm-bubble">
            <div class="cm-content">${safe}</div>
          </div>`;
        scroll.appendChild(wrap);
        scroll.scrollTop = scroll.scrollHeight;
      } catch (e) { log('append err', e); }
    };
  }

  // ============ BOOT ============
  async function boot() {
    const ok = await waitFor(() => window._UIAdapter && typeof window._UIAdapter.runOverseer === 'function');
    if (!ok) { log('⚠️ UIAdapter non pronto dopo timeout'); return; }
    log('UIAdapter pronto — installo enhancers');

    setupAppendHelper();
    addMicButton();
    addFileButton();
    addTtsButton();
    wireMacrossCompile();
    observeChatForTts();

    // Re-applica gli enhancer su click dei pulsanti che fanno re-render della chat
    // (evitiamo MutationObserver che causava loop infiniti)
    setInterval(() => {
      if (!document.getElementById('mb-mic')) addMicButton();
      if (!document.getElementById('mb-file-btn')) addFileButton();
      if (!document.getElementById('mb-tts')) addTtsButton();
      if (!document.getElementById('mm-compile-run')?.dataset?.wired) wireMacrossCompile();
    }, 1500);

    // Pre-carica le voci TTS (alcuni browser le caricano lazy)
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
