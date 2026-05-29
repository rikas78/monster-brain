class Orderly {
  constructor() {
    this.id = 'O';
    this.name = 'Orderly';
    this.role = 'Ordine, struttura, processi';
    this.traits = ['ordine', 'struttura', 'checklist', 'procedura', 'compliance'];
    this.power = 88;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    let items;
    if (Array.isArray(p)) items = p;
    else if (p && Array.isArray(p.items)) items = p.items;
    else if (typeof p === 'string') items = p.split(/[,\n;]/);
    else items = [];
    const cleaned = items.map(s => String(s).trim()).filter(Boolean);
    const sorted = cleaned.slice().sort((a, b) => a.localeCompare(b));
    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'structure',
        original: cleaned,
        sorted,
        checklist: sorted.map((item, i) => ({ index: i + 1, item, done: false })),
        count: sorted.length,
        power: this.power
      }
    };
  }
}

export default Orderly;
export { Orderly };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Orderly());
