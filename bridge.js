// =====================================================
// BRIDGE - Collegamento UI ↔ Runtime
// =====================================================

import MB from './bootstrap.js'
import { Archivist } from './archivist.js'

// Inizializza Archivist (unico punto di contatto)
const archivist = new Archivist()

export const Bridge = {
  // Parla con Archivista (l'unico che dovresti chiamare)
  async talk(message) {
    return await archivist.speak(message)
  },
  
  // Metodo legacy per compatibilità
  async chat(message) {
    return await archivist.speak(message)
  },

  async run(agentId, payload = {}) {
    return await MB.runner.run(agentId, payload)
  },

  async macross(code, payload = {}) {
    return await MB.macross.execute(code, payload)
  },

  getRegistry() {
    return MB.registry.list()
  },

  getMemory() {
    return MB.memory.snapshot()
  },

  getLogs() {
    return MB.logs.list()
  },

  getTasks() {
    return MB.tasks.list()
  },

  getRouting() {
    return MB.routing.list()
  },

  isReady() {
    return !!(MB && MB.overseer && MB.runner && MB.macross)
  }
}

window.Bridge = Bridge