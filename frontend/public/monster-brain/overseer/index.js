class OverseerEngine {
  constructor({ registry, runner } = {}) {
    if (!registry) throw new Error('OverseerEngine: registry required');
    if (!runner) throw new Error('OverseerEngine: runner required');
    this.registry = registry;
    this.runner = runner;
  }

  score(input, keeper) {
    const text = String(input == null ? '' : input).toLowerCase();
    const traits = Array.isArray(keeper.traits) ? keeper.traits : [];
    let s = (keeper.power || 80) / 100;
    traits.forEach(t => {
      const tt = String(t).toLowerCase();
      if (tt && text.includes(tt)) s += 2;
    });
    return Math.round(s * 100) / 100;
  }

  choose(input, options = {}) {
    const all = this.registry.list();
    const filter = typeof options.filter === 'function' ? options.filter : null;
    const candidates = filter ? all.filter(filter) : all;
    return candidates
      .map(k => ({ keeper: k, score: this.score(input, k) }))
      .sort((a, b) => b.score - a.score);
  }

  async handle(input, options = {}) {
    const ranked = this.choose(input, options);
    if (!ranked.length) {
      return {
        ok: false,
        input,
        chosen: [],
        candidates: [],
        results: [],
        error: { kind: 'NO_KEEPER', message: 'No keeper available in registry' }
      };
    }
    const topN = typeof options.topN === 'number' && options.topN > 0 ? options.topN : 1;
    const selected = ranked.slice(0, topN);
    const results = [];
    for (const entry of selected) {
      const r = await this.runner.run(
        entry.keeper,
        options.payload != null ? options.payload : input
      );
      results.push({
        keeperId: entry.keeper.id,
        keeperName: entry.keeper.name,
        score: entry.score,
        result: r
      });
    }
    const allOk = results.every(r => r.result && r.result.ok);
    return {
      ok: allOk,
      input,
      chosen: selected.map(s => s.keeper.id),
      candidates: ranked.slice(0, 5).map(c => ({ id: c.keeper.id, score: c.score })),
      results
    };
  }
}

export default OverseerEngine;
export { OverseerEngine };
