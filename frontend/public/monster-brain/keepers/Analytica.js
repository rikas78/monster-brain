class Analytica {
  constructor() {
    this.id = 'A';
    this.name = 'Analytica';
    this.role = 'Analisi, logica, dati';
    this.traits = ['analisi', 'ricerca', 'dati', 'verifica', 'kpi'];
    this.power = 92;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    const text = typeof p === 'string' ? p : (p.text || p.input || '');
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const unique = new Set(words.map(w => w.toLowerCase()));
    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'analyze',
        input: text,
        metrics: {
          chars: text.length,
          words: words.length,
          uniqueWords: unique.size,
          lexicalDensity: words.length ? Math.round((unique.size / words.length) * 100) / 100 : 0,
          power: this.power
        },
        summary: 'Analisi: ' + words.length + ' parole, ' + text.length + ' caratteri'
      }
    };
  }
}

export default Analytica;
export { Analytica };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Analytica());
