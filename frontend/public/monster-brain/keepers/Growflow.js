class Growflow {
  constructor() {
    this.id = 'G';
    this.name = 'Growflow';
    this.role = 'Crescita, espansione, continuità';
    this.traits = ['crescita', 'espansione', 'scalabilita', 'flusso', 'miglioramento'];
    this.power = 86;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    const base = typeof p === 'number' ? p : (p.value != null ? Number(p.value) : 1);
    const horizon = (p && typeof p.horizon === 'number') ? p.horizon : 5;
    const factor = (p && typeof p.factor === 'number') ? p.factor : 1.15;
    const projection = [];
    let v = base;
    for (let i = 0; i <= horizon; i++) {
      projection.push({ step: i, value: Math.round(v * 100) / 100 });
      v = v * factor;
    }
    const finalValue = projection[projection.length - 1].value;
    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'grow',
        base,
        horizon,
        factor,
        projection,
        finalValue,
        growthPct: base ? Math.round(((finalValue - base) / base) * 100) : 0,
        power: this.power
      }
    };
  }
}

export default Growflow;
export { Growflow };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Growflow());
