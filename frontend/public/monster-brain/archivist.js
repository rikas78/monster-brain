import { Bridge } from './bridge.js'

export class Archivist {
  constructor() { this.history = [] }
  async speak(userMessage) {
    this.history.push({ role: 'user', content: userMessage, ts: Date.now() })
    const reply = await Bridge.overseer(userMessage)
    this.history.push({ role: 'archivist', content: reply, ts: Date.now() })
    return reply
  }
  getHistory() { return this.history }
  clearHistory() { this.history = []; return "History cleared." }
}
