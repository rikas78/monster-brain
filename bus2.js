// =====================================================
// BUS2 - Message Bus interno di Monster Brain
// =====================================================

export const Bus2 = {
  _listeners: {},
  
  on(event, handler) {
    if (!this._listeners[event]) this._listeners[event] = []
    this._listeners[event].push(handler)
    return () => this.off(event, handler)
  },
  
  off(event, handler) {
    if (!this._listeners[event]) return
    this._listeners[event] = this._listeners[event].filter(h => h !== handler)
  },
  
  emit(event, payload) {
    const handlers = this._listeners[event] || []
    handlers.forEach(handler => {
      try {
        handler(payload)
      } catch (err) {
        console.error(`Bus2 error in "${event}":`, err)
      }
    })
  },
  
  async emitAsync(event, payload) {
    const handlers = this._listeners[event] || []
    return await Promise.all(handlers.map(h => h(payload)))
  },
  
  getEvents() {
    return Object.keys(this._listeners)
  },
  
  clear() {
    this._listeners = {}
  }
}

window.Bus2 = Bus2