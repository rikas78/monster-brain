class RoutingEngine {
  constructor({ runner, registry } = {}) {
    this.runner = runner || null;
    this.registry = registry || null;
    this._rules = [];
    this._seq = 0;
  }

  addRule(trigger, handler, options = {}) {
    if (trigger === undefined || trigger === null) {
      throw new Error('RoutingEngine: invalid trigger');
    }
    if (handler === undefined || handler === null) {
      throw new Error('RoutingEngine: invalid handler');
    }
    this._seq += 1;
    const rule = {
      id: options.id || ('rule-' + this._seq),
      trigger,
      handler,
      priority: typeof options.priority === 'number' ? options.priority : 0,
      enabled: options.enabled !== false,
      meta: options.meta || {}
    };
    this._rules.push(rule);
    this._rules.sort((a, b) => b.priority - a.priority);
    return rule;
  }

  removeRule(id) {
    const i = this._rules.findIndex(r => r.id === id);
    if (i < 0) return false;
    this._rules.splice(i, 1);
    return true;
  }

  list() {
    return this._rules.slice();
  }

  get(id) {
    return this._rules.find(r => r.id === id) || null;
  }

  setEnabled(id, enabled) {
    const r = this.get(id);
    if (!r) return false;
    r.enabled = enabled !== false;
    return true;
  }

  _matches(trigger, input) {
    if (typeof trigger === 'string') {
      return typeof input === 'string' && input.toLowerCase().includes(trigger.toLowerCase());
    }
    if (trigger instanceof RegExp) {
      return typeof input === 'string' && trigger.test(input);
    }
    if (typeof trigger === 'function') {
      try { return !!trigger(input); } catch (_) { return false; }
    }
    return false;
  }

  match(input) {
    return this._rules.filter(r => r.enabled && this._matches(r.trigger, input));
  }

  _resolveHandler(handler) {
    if (typeof handler === 'string') {
      return this.registry ? this.registry.get(handler) : null;
    }
    if (handler && typeof handler === 'object' && typeof handler.run === 'function') {
      return handler;
    }
    if (typeof handler === 'function') {
      this._seq += 1;
      return { id: 'inline-' + this._seq, name: 'inline', run: handler };
    }
    return null;
  }

  async route(input, payload, options = {}) {
    const matched = this.match(input);
    if (!matched.length) {
      return { ok: true, input, matched: 0, results: [] };
    }
    const stopOnFirstSuccess = options.stopOnFirstSuccess === true;
    const stopOnFirstError = options.stopOnFirstError === true;
    const effective = payload !== undefined ? payload : input;
    const results = [];

    for (const rule of matched) {
      const agent = this._resolveHandler(rule.handler);
      if (!agent) {
        results.push({
          ruleId: rule.id,
          ok: false,
          error: { kind: 'NO_HANDLER', message: 'Handler not resolvable for rule ' + rule.id }
        });
        if (stopOnFirstError) break;
        continue;
      }
      let r;
      if (this.runner) {
        r = await this.runner.run(agent, effective);
      } else {
        try {
          const data = await agent.run({ payload: effective }, effective);
          r = { ok: true, data };
        } catch (e) {
          r = { ok: false, error: { kind: 'AGENT_THREW', message: e.message || String(e) } };
        }
      }
      results.push({
        ruleId: rule.id,
        ok: !!r.ok,
        result: r
      });
      if (r.ok && stopOnFirstSuccess) break;
      if (!r.ok && stopOnFirstError) break;
    }
    return {
      ok: results.length > 0 && results.every(r => r.ok),
      input,
      matched: matched.length,
      results
    };
  }
}

export default RoutingEngine;
export { RoutingEngine };
