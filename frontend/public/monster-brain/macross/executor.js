class MacrossExecutor {
  constructor({ registry, runner } = {}) {
    if (!registry) throw new Error('MacrossExecutor: registry required');
    if (!runner) throw new Error('MacrossExecutor: runner required');
    this.registry = registry;
    this.runner = runner;
  }

  parse(code) {
    if (typeof code !== 'string') return [];
    const parts = code.split('-');
    if (parts.length < 3) return [];
    const ids = parts[2].split('').filter(Boolean);
    return ids;
  }

  validatePayload(payload) {
    const errors = [];
    if (payload === undefined) errors.push('payload required');
    return { ok: errors.length === 0, errors };
  }

  async execute(code, payload, options = {}) {
    const ids = this.parse(code);
    if (!ids.length) {
      return {
        ok: false,
        code,
        steps: [],
        error: { kind: 'INVALID_CODE', message: 'Invalid MACROSS code: ' + code }
      };
    }
    const v = this.validatePayload(payload);
    if (!v.ok) {
      return {
        ok: false,
        code,
        steps: [],
        error: { kind: 'INVALID_PAYLOAD', message: v.errors.join(', '), details: v.errors }
      };
    }
    const mode = options.mode === 'parallel' ? 'parallel' : 'pipe';
    const stopOnError = options.stopOnError !== false;
    const steps = [];
    let current = payload;

    if (mode === 'parallel') {
      const promises = ids.map(id => {
        const keeper = this.registry.get(id);
        if (!keeper) {
          return Promise.resolve({
            keeperId: id,
            ok: false,
            error: { kind: 'KEEPER_NOT_FOUND', message: 'Missing keeper: ' + id }
          });
        }
        return this.runner.run(keeper, payload).then(r => ({
          keeperId: id,
          ok: r.ok,
          result: r
        }));
      });
      const settled = await Promise.all(promises);
      settled.forEach(s => steps.push(s));
      const allOk = steps.every(s => s.ok);
      return {
        ok: allOk,
        code,
        mode,
        steps,
        data: steps.map(s => s.result && s.result.data),
        error: allOk ? null : { kind: 'PARALLEL_FAIL', message: 'One or more steps failed' }
      };
    }

    for (const id of ids) {
      const keeper = this.registry.get(id);
      if (!keeper) {
        const err = { kind: 'KEEPER_NOT_FOUND', message: 'Missing keeper: ' + id };
        steps.push({ keeperId: id, ok: false, error: err });
        if (stopOnError) return { ok: false, code, mode, steps, error: err };
        continue;
      }
      const result = await this.runner.run(keeper, current);
      steps.push({ keeperId: id, ok: result.ok, result });
      if (!result.ok) {
        if (stopOnError) return { ok: false, code, mode, steps, error: result.error };
        continue;
      }
      current = result.data;
    }
    const allOk = steps.every(s => s.ok);
    return { ok: allOk, code, mode, steps, data: current, error: allOk ? null : { kind: 'PIPE_FAIL', message: 'One or more steps failed' } };
  }
}

export default MacrossExecutor;
export { MacrossExecutor };
