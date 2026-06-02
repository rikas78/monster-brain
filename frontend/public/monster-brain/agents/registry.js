class AgentRegistry {
  constructor() {
    this._agents = new Map();
  }

  register(agent) {
    if (
      !agent ||
      typeof agent !== 'object' ||
      typeof agent.id !== 'string' ||
      agent.id.trim() === '' ||
      typeof agent.name !== 'string' ||
      typeof agent.run !== 'function'
    ) {
      throw new Error('AgentRegistry: invalid agent');
    }
    if (this._agents.has(agent.id)) {
      throw new Error('AgentRegistry: duplicate id');
    }
    this._agents.set(agent.id, agent);
    return agent;
  }

  get(id) {
    if (typeof id !== 'string') return null;
    return this._agents.has(id) ? this._agents.get(id) : null;
  }

  list() {
    return Array.from(this._agents.values());
  }

  has(id) {
    return typeof id === 'string' && this._agents.has(id);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AgentRegistry;
  module.exports.AgentRegistry = AgentRegistry;
  module.exports.agentsRegistry = new AgentRegistry();
}
if (typeof window !== 'undefined') {
  window.AgentRegistry = AgentRegistry;
}
