import MB from './bootstrap.js'
import { Archivist } from './archivist.js'

const archivist = new Archivist()

export const Bridge = {
  talk: async (msg) => archivist.speak(msg),
  chat: async (msg) => archivist.speak(msg),
  overseer: async (message) => MB.overseer.handle(message),
  run: async (id, payload) => MB.runner.run(id, payload),
  macross: async (code, payload) => MB.macross.execute(code, payload),
  setProject: (name) => MB.runner.setProject(name),
  getRegistry: () => MB.registry.list(),
  getMemory: () => MB.memory.snapshot(),
  getLogs: () => MB.logs.list(),
  getTasks: () => MB.tasks.list(),
  isReady: () => !!(MB && MB.overseer && MB.runner && MB.macross)
}

window.Bridge = Bridge
