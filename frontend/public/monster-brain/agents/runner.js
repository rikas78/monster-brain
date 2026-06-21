import { agentsRegistry } from './registry.js'

/**
 * AgentRunner — chiama il backend FastAPI (/api/agent/chat) che usa Gemini 3 Flash
 * tramite la Emergent LLM Key. Supporta sia chiamate atomiche che streaming SSE
 * token-by-token. Fallback su template offline se il backend non è raggiungibile.
 */

function getApiBase() {
  try {
    if (window.location.protocol === 'file:') return null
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
  setSession(id) { if (id) this.sessionId = id }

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

  /**
   * Streaming SSE token-by-token.
   * @param {string} id - agent id
   * @param {object} payload - { message, input, sessionId? }
   * @param {(delta:string, full:string)=>void} onChunk - callback per ogni delta
   * @returns {Promise<{agent,output,ts}>}
   */
  async stream(id, payload = {}, onChunk) {
    const a = this.getAgent(id)
    if (!a) throw new Error(`Agent not found: ${id}`)
    const m = payload.message || payload.input || ''
    const sessionId = payload.sessionId || this.sessionId

    if (!this.apiBase) {
      const out = fallbackFor(a.id, m)
      onChunk && onChunk(out, out)
      return { agent: a.id, type: a.type, name: a.name, output: out, ts: Date.now() }
    }

    let full = ''
    try {
      const res = await fetch(`${this.apiBase}/api/agent/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_id: a.id,
          message: m,
          session_id: sessionId,
          project_name: this.projectName || undefined,
        }),
      })
      if (!res.ok || !res.body) throw new Error(`stream-${res.status}`)

      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split('\n\n')
        buffer = events.pop()
        for (const evt of events) {
          const line = evt.split('\n').find(l => l.startsWith('data: '))
          if (!line) continue
          try {
            const payload = JSON.parse(line.slice(6))
            if (payload.delta) {
              full += payload.delta
              onChunk && onChunk(payload.delta, full)
            } else if (payload.error) {
              throw new Error('llm-error: ' + payload.error)
            } else if (payload.done) {
              // fine
            }
          } catch (parseErr) {
            console.warn('[AgentRunner] sse parse:', parseErr.message)
          }
        }
      }
    } catch (e) {
      console.warn('[AgentRunner] stream failed:', e.message)
      if (!full) {
        full = fallbackFor(a.id, m)
        onChunk && onChunk(full, full)
      }
    }
    return { agent: a.id, type: a.type, name: a.name, output: full, ts: Date.now() }
  }
}
