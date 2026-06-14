// =====================================================
// MACROSS WIDGET - Interfaccia UI per MACROSS
// =====================================================

import { Bridge } from './monster-brain/bridge.js'

export const MacrossWidget = {
  mount(element, project) {
    if (!element) return
    
    const projectName = project?.name || 'Progetto'
    const defaultCode = project?.macrossCode || 'MACROSS-A2-AO'
    
    element.innerHTML = `
      <div style="padding: 16px; height: 100%; display: flex; flex-direction: column; gap: 12px;">
        <div style="border-bottom: 1px solid #334; padding-bottom: 8px;">
          <h3 style="margin: 0;">◇ MACROSS EXECUTOR · ${escapeHtml(projectName)}</h3>
        </div>
        <div>
          <label style="font-size: 12px;">CODICE</label>
          <input type="text" id="macross-code" value="${escapeHtml(defaultCode)}" 
                 style="width: 100%; padding: 8px; background: #1a1a2a; border: 1px solid #334; 
                        color: #eee; border-radius: 6px; font-family: monospace;">
        </div>
        <div>
          <label style="font-size: 12px;">INPUT</label>
          <textarea id="macross-input" rows="4" 
                    style="width: 100%; padding: 8px; background: #1a1a2a; border: 1px solid #334; 
                           color: #eee; border-radius: 6px; font-family: monospace;"
                    placeholder='Testo o JSON'></textarea>
        </div>
        <button id="macross-execute" 
                style="background: #3a7bff; border: none; color: white; padding: 10px; 
                       border-radius: 6px; cursor: pointer;">▶ ESEGUI</button>
        <div id="macross-output" 
             style="background: #0d0d1a; border: 1px solid #334; border-radius: 6px; 
                    padding: 12px; font-family: monospace; font-size: 12px; 
                    min-height: 100px; overflow: auto;">
          —
        </div>
      </div>
    `
    
    const codeInput = element.querySelector('#macross-code')
    const inputArea = element.querySelector('#macross-input')
    const execBtn = element.querySelector('#macross-execute')
    const outputDiv = element.querySelector('#macross-output')
    
    execBtn.onclick = async () => {
      const code = codeInput.value.trim()
      let rawInput = inputArea.value.trim()
      let payload = rawInput
      try { payload = JSON.parse(rawInput) } catch(e) {}
      
      outputDiv.innerHTML = '⏳ Esecuzione...'
      try {
        const result = await Bridge.macross(code, payload)
        outputDiv.innerHTML = typeof result === 'string' ? result : JSON.stringify(result, null, 2)
      } catch(err) {
        outputDiv.innerHTML = `❌ ${err.message}`
      }
    }
  }
}

function escapeHtml(s) {
  if (!s) return ''
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

window.MacrossWidget = MacrossWidget