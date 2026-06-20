import { Bridge } from './bridge.js'

export const UIAdapter = {
  runOverseer: async (text) => Bridge.overseer(text),
  runKeeper: async (id, payload) => Bridge.run(id, payload),
  runMacross: async (code, payload) => Bridge.macross(code, payload),
  setProject: (name) => Bridge.setProject(name),
  getRegistry: () => Bridge.getRegistry(),
  getMemory: () => Bridge.getMemory(),
  getLogs: () => Bridge.getLogs(),
  getTasks: () => Bridge.getTasks(),
  isReady: () => Bridge.isReady()
}

window._UIAdapter = UIAdapter
window._UIAdapterReady = Promise.resolve()
console.log('✅ UIAdapter ready (real Overseer · Gemini 3 Flash)')
