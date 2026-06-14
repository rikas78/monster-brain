// ============== OVERSEER ENGINE (CORRETTO) ==============
class OverseerEngine {
  async handle(message) {
    const lower = message.toLowerCase()
    let agentId = 'spark' // default creatività
    
    // Routing intelligente
    if (lower.includes('analisi') || lower.includes('logica') || lower.includes('dati') || lower.includes('analizza'))
      agentId = 'analytica'
    else if (lower.includes('ordine') || lower.includes('struttura') || lower.includes('checklist') || lower.includes('organizza'))
      agentId = 'orderly'
    else if (lower.includes('creativ') || lower.includes('idea') || lower.includes('concetto') || lower.includes('inventa'))
      agentId = 'spark'
    else if (lower.includes('cambio') || lower.includes('distorsione') || lower.includes('stravolgi'))
      agentId = 'wildshift'
    else if (lower.includes('crescita') || lower.includes('evoluzione') || lower.includes('migliora'))
      agentId = 'growflow'
    else if (lower.includes('focus') || lower.includes('chiarezza') || lower.includes('semplifica'))
      agentId = 'calmmind'
    else if (lower.includes('tono') || lower.includes('empatia') || lower.includes('comunicazione') || lower.includes('messaggio'))
      agentId = 'empathos'
    
    console.log(`🧠 Overseer: routing a ${agentId} per: "${message}"`)
    
    const result = await runner.run(agentId, { message })
    Bus2.emit('overseer:response', { message, result })
    
    // ESTRATTO CORRETTAMENTE L'OUTPUT
    let outputText = ""
    if (typeof result === 'string') {
      outputText = result
    } else if (result && typeof result === 'object') {
      outputText = result.output || result.message || result.text || JSON.stringify(result)
    } else {
      outputText = String(result)
    }
    
    // Aggiunge emoji in base all'agente
    const emojiMap = {
      analytica: '📊',
      spark: '💡',
      wildshift: '🌀',
      growflow: '🌱',
      calmmind: '🧘',
      orderly: '📋',
      empathos: '💬'
    }
    const emoji = emojiMap[agentId] || '🧠'
    
    return `${emoji} ${outputText}`
  }
}