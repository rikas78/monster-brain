class Wildshift {
  constructor() {
    this.id = 'W';
    this.name = 'Wildshift';
    this.role = 'Disruption, creatività radicale';
    this.traits = ['disruption', 'creativita', 'azzardo', 'rottura', 'wildcard'];
    this.power = 80;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    const input = typeof p === 'string' ? p : (p.text || p.input || '');
    const tokens = input.split(/\s+/).filter(Boolean);
    const reversed = tokens.slice().reverse().join(' ');
    const shuffled = tokens.slice().sort(() => Math.random() - 0.5).join(' ');
    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'disrupt',
        input,
        variations: {
          reversed,
          shuffled,
          negation: 'E se ' + (input || 'questo') + ' non esistesse affatto?',
          extreme: input + ' x100',
          opposite: input + ' (versione opposta)'
        },
        power: this.power
      }
    };
  }
}

export default Wildshift;
export { Wildshift };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Wildshift());
