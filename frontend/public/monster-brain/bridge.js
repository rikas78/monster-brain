import MB from './bootstrap.js'
import { Archivist } from './archivist.js'

const archivist = new Archivist()

export const Bridge = {
  talk: async (msg) => archivist.speak(msg),
  chat: async (msg) => archivist.speak(msg),
  overseer: async (message) => MB.overseer.handle(message),
  overseerStream: async (message, onChunk) => MB.overseer.handleStream(message, onChunk),
  run: async (id, payload) => MB.runner.run(id, payload),
  runStream: async (id, payload, onChunk) => MB.runner.stream(id, payload, onChunk),
  macross: async (code, payload, onStep) => MB.macross.execute(code, payload, onStep),
  setProject: (name) => MB.runner.setProject(name),
  setSession: (id) => MB.runner.setSession(id),
  getRegistry: () => MB.registry.list(),
  // Engines
  getMemory: () => MB.memory.snapshot(),
  setMemory: (k, v) => MB.memory.set(k, v),
  deleteMemory: (k) => MB.memory.delete(k),
  getLogs: () => MB.logs.list(),
  clearLogs: () => MB.logs.clear(),
  addLog: (s, m, d) => MB.logs.add(s, m, d),
  getTasks: () => MB.tasks.list(),
  addTask: (t) => MB.tasks.enqueue(t),
  completeTask: (id) => MB.tasks.complete(id),
  removeTask: (id) => MB.tasks.remove(id),
  getRoutes: () => MB.routing.list(),
  addRoute: (r) => MB.routing.add(r),
  removeRoute: (i) => MB.routing.remove(i),
  // Bus
  on: (evt, fn) => MB.bus.on(evt, fn),
  off: (evt, fn) => MB.bus.off(evt, fn),
  isReady: () => !!(MB && MB.overseer && MB.runner && MB.macross)
}

window.Bridge = Bridge
