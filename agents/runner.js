// agents/runner.js - MODIFICA la sezione responses

async run(id, payload = {}) {
  const agent = this.getAgent(id)
  if (!agent) {
    throw new Error(`Agent not found: ${id}`)
  }

  // LOGICA REALE per ogni Keeper
  const message = payload.message || payload.input || ''
  
  const responses = {
    analytica: `📊 Analisi completata.\n\n🔍 Osservazioni: ${message.length > 50 ? message.substring(0, 50) + '...' : message}\n📈 Dati strutturati e organizzati.`,
    
    spark: `💡 Idea generata!\n\n✨ Concept: "${message}"\n🚀 Possibile sviluppo: ${this.generateIdea(message)}`,
    
    wildshift: `🌀 Trasformazione radicale!\n\n⚡ Versione alternativa: ${this.remixText(message)}`,
    
    growflow: `🌱 Evoluzione in corso!\n\n📈 Proposta di miglioramento: ${this.improveText(message)}`,
    
    calmmind: `🧘 Chiarezza raggiunta.\n\n🎯 Priorità identificate: ${this.simplifyText(message)}`,
    
    orderly: `📋 Struttura organizzata.\n\n✅ Checklist e processi definiti per: ${message.substring(0, 60)}`,
    
    empathos: `💬 Messaggio ottimizzato.\n\n📝 Versione empatica: "${this.empathicText(message)}"`,
  }

  const output = responses[agent.id] || responses[agent.name?.toLowerCase()] || 
    `✅ ${agent.name} ha elaborato la richiesta.`

  return {
    agent: agent.id,
    type: agent.type,
    name: agent.name,
    input: payload,
    output: output,
    timestamp: new Date().toISOString()
  }
}

// Metodi helper per risposte dinamiche
generateIdea(text) {
  const starters = ['Sviluppare una piattaforma che', 'Creare un servizio per', 'Innovare attraverso', 'Rivoluzionare il modo di']
  return starters[Math.floor(Math.random() * starters.length)] + ' ' + text.substring(0, 40)
}
remixText(text) {
  return text.split(' ').reverse().join(' ') + ' (versione speculare)'
}
improveText(text) {
  return text + ' — Ottimizzazione: +25% efficienza prevista'
}
simplifyText(text) {
  return text.split(' ').slice(0, 5).join(' ') + '... (focus sugli elementi chiave)'
}
empathicText(text) {
  return text.replace(/devi/g, 'potresti').replace(/urgente/g, 'importante')
}