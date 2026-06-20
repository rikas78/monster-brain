import { agentsRegistry } from './registry.js'

/**
 * AgentRunner — chiama il backend FastAPI (/api/agent/chat) che usa Gemini 3 Flash
 * tramite la Emergent LLM Key. In assenza di backend (uso locale via python3 -m http.server)
 * effettua fallback su template offline così l'app resta utilizzabile.
 */

// Backend URL: l'iframe è servito dallo stesso origin del backend in preview Emergent.
// In locale (file:// o python -m http.server) non c'è backend → fallback offline.
function getApiBase() {
  try {
    if (window.location.protocol === 'file:') return null
    // L'iframe vive sullo stesso origin del React shell → /api è proxato a :8001
    return window.location.origin
  } catch { return null }
}

const FALLBACK_TEMPLATES = {
  analytica: m => `📊 **Analytica** _(offline)_\n🔍 Analisi: "${m.substring(0,80)}"\n📈 Struttura e correlazioni identificate.`,
  spark:     m => `💡 **Spark** _(offline)_\n✨ Idea: "${m.substring(0,60)}"\n🚀 Concetto innovativo.`,
  wildshift: m => `🌀 **WildShift** _(offline)_\n⚡ Versione alternativa: ${m.split(' ').reverse().join(' ')}`,
  growflow:  () => `🌱 **GrowFlow** _(offline)_\n📈 Evoluzione: +30% efficienza, scalabile.`,
  calmmind:  m => `🧘 **CalmMind** _(offline)_\n🎯 Focus: ${m.split(' ').slice(0,6).join(' ')}...`,
  orderly:   () => `📋 **Orderly** _(offline)_\n✅ Checklist: obiettivi→risorse→timeline→monitoring`,
  empathos:  m => `💬 **Empathos** _(offline)_\n💙 "${m}"`,
  evoker_cad:   () => `📐 **Evoker-CAD** _(offline)_\n📏 Blueprint analizzato, modello 3D generato.`,
  evoker_media: () => `🎬 **Evoker-Media** _(offline)_\n🎥 Scene rilevate, storyboard creato.`,
  evoker_photo: () => `📸 **Evoker-Photo** _(offline)_\n🖼️ Composizione ottimizzata, varianti pronte.`,
  evoker_audio: () => `🎵 **Evoker-Audio** _(offline)_\n🎧 BPM rilevati, pattern generati.`,
  evoker_rover: () => `🤖 **Evoker-Rover** _(offline)_\n🚀 Missione pianificata, waypoints impostati.`,
  overseer:     m => `🧠 **Overseer** _(offline)_\nHo ricevuto: "${m.substring(0,80)}". Backend LLM non raggiungibile.`,
}

function fallbackFor(agentId, message) {
  const fn = FALLBACK_TEMPLATES[agentId] || (() => `✅ ${agentId}: processato (offline).`)
  return fn(message || '')
}

export class AgentRunner {
  constructor(c = {}) {
    this.c = c
    this.apiBase = getApiBase()
    this.sessionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'sim-' + Date.now()
    this.projectName = null
  }

  setProject(name) { this.projectName = name }

  getAgent(id) {
    const l = String(id || '').toLowerCase()
    return agentsRegistry[l] || Object.values(agentsRegistry).find(a => a.name?.toLowerCase() === l)
  }

  async _callBackend(agentId, message) {
    if (!this.apiBase) throw new Error('no-backend')
    const res = await fetch(`${this.apiBase}/api/agent/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_id: agentId,
        message,
        session_id: this.sessionId,
        project_name: this.projectName || undefined,
      }),
    })
    if (!res.ok) throw new Error(`backend-${res.status}`)
    const data = await res.json()
    return data.output
  }

  async run(id, payload = {}) {
    const a = this.getAgent(id)
    if (!a) throw new Error(`Agent not found: ${id}`)
    const m = payload.message || payload.input || ''

    let output
    try {
      output = await this._callBackend(a.id, m)
    } catch (e) {
      console.warn(`[AgentRunner] backend failed for ${a.id}:`, e.message, '→ fallback')
      output = fallbackFor(a.id, m)
    }
    return { agent: a.id, type: a.type, name: a.name, input: payload, output, ts: Date.now() }
  }
}
