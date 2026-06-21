import { Bridge } from './bridge.js'

export const UIAdapter = {
  // Chat
  runOverseer: async (text) => Bridge.overseer(text),
  streamOverseer: async (text, onChunk) => Bridge.overseerStream(text, onChunk),
  runKeeper: async (id, payload) => Bridge.run(id, payload),
  streamKeeper: async (id, payload, onChunk) => Bridge.runStream(id, payload, onChunk),
  runMacross: async (code, payload, onStep) => Bridge.macross(code, payload, onStep),

  // Project / session
  setProject: (name) => Bridge.setProject(name),
  setSession: (id) => Bridge.setSession(id),

  // Registry
  getRegistry: () => Bridge.getRegistry(),

  // Engines
  getMemory: () => Bridge.getMemory(),
  setMemory: (k, v) => Bridge.setMemory(k, v),
  deleteMemory: (k) => Bridge.deleteMemory(k),
  getLogs: () => Bridge.getLogs(),
  clearLogs: () => Bridge.clearLogs(),
  addLog: (s, m, d) => Bridge.addLog(s, m, d),
  getTasks: () => Bridge.getTasks(),
  addTask: (t) => Bridge.addTask(t),
  completeTask: (id) => Bridge.completeTask(id),
  removeTask: (id) => Bridge.removeTask(id),
  getRoutes: () => Bridge.getRoutes(),
  addRoute: (r) => Bridge.addRoute(r),
  removeRoute: (i) => Bridge.removeRoute(i),

  // Event bus
  on: (evt, fn) => Bridge.on(evt, fn),
  off: (evt, fn) => Bridge.off(evt, fn),

  isReady: () => Bridge.isReady()
}

window._UIAdapter = UIAdapter
window._UIAdapterReady = Promise.resolve()
console.log('✅ UIAdapter ready (Gemini 3 Flash · streaming + engines)')
