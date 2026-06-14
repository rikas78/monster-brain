// =====================================================
// ARCHIVIST - Interfaccia unica con l'utente
// =====================================================

import { Bridge } from './bridge.js'

export class Archivist {
  constructor() {
    this.name = "Archivista"
    this.role = "Interfaccia conversazionale e coordinatore"
    this.conversationHistory = []
  }

  // PARLA CON L'UTENTE - UNICO PUNTO DI CONTATTO
  async speak(userMessage) {
    console.log(`👤 Utente: ${userMessage}`)
    
    // Salva nella cronologia
    this.conversationHistory.push({ role: 'user', content: userMessage, timestamp: Date.now() })
    
    // 1. Prima capisce cosa serve
    const intent = this.understandIntent(userMessage)
    
    // 2. Chiede all'Overseer di eseguire
    const result = await Bridge.run('overseer', { 
      message: userMessage,
      intent: intent,
      history: this.conversationHistory.slice(-5)
    })
    
    // 3. Formatta la risposta in modo umano
    const reply = this.formatReply(result, intent)
    
    // 4. Salva la risposta
    this.conversationHistory.push({ role: 'archivist', content: reply, timestamp: Date.now() })
    
    console.log(`📚 Archivista: ${reply}`)
    return reply
  }

  // Capisce l'intento dell'utente
  understandIntent(message) {
    const lower = message.toLowerCase()
    
    if (lower.includes('analisi') || lower.includes('analizza') || lower.includes('dato'))
      return 'analysis'
    if (lower.includes('crea') || lower.includes('idea') || lower.includes('inventa'))
      return 'creative'
    if (lower.includes('ordina') || lower.includes('struttura') || lower.includes('organizza'))
      return 'structure'
    if (lower.includes('migliora') || lower.includes('evolvi') || lower.includes('ottimizza'))
      return 'improve'
    if (lower.includes('tono') || lower.includes('messaggio') || lower.includes('comunica'))
      return 'communication'
    if (lower.includes('semplifica') || lower.includes('chiarisci'))
      return 'simplify'
    if (lower.includes('stravolgi') || lower.includes('cambia') || lower.includes('remixa'))
      return 'transform'
    
    return 'general'
  }

  // Formatta la risposta in modo umano
  formatReply(result, intent) {
    let text = ""
    if (result && typeof result === 'object') {
      text = result.output || result.message || result.text || JSON.stringify(result)
    } else if (typeof result === 'string') {
      text = result
    } else {
      text = "Ho elaborato la tua richiesta."
    }
    
    return this.humanize(text, intent)
  }

  // Rende la risposta più naturale
  humanize(text, intent) {
    const prefixes = {
      analysis: "📊 ",
      creative: "💡 ",
      structure: "📋 ",
      improve: "🌱 ",
      communication: "💬 ",
      simplify: "🧘 ",
      transform: "🌀 ",
      general: "🧠 "
    }
    
    const prefix = prefixes[intent] || "📚 "
    return prefix + text
  }

  // Ottieni cronologia conversazione
  getHistory() {
    return this.conversationHistory
  }

  // Resetta conversazione
  clearHistory() {
    this.conversationHistory = []
    return "🧹 Cronologia conversazione cancellata."
  }
}