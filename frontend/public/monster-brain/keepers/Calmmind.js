class Calmmind {
  constructor() {
    this.id = 'C';
    this.name = 'Calmmind';
    this.role = 'Calma, focus, lucidità';
    this.traits = ['calma', 'focus', 'lucidita', 'decisione', 'equilibrio'];
    this.power = 90;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    let options;
    if (Array.isArray(p)) options = p;
    else if (p && Array.isArray(p.options)) options = p.options;
    else options = [];

    const ranked = options.map((o, i) => {
      const text = typeof o === 'string' ? o : (o && o.text) || '';
      let focusScore = 50;
      if (/urgent|adesso|subito|panic/i.test(text)) focusScore -= 20;
      if (/long.?term|lungo|sostenibile|strategic/i.test(text)) focusScore += 15;
      if (/risk|rischio|pericolo/i.test(text)) focusScore -= 10;
      if (/chiaro|semplice|focus|priorit/i.test(text)) focusScore += 10;
      return { index: i, option: o, focusScore };
    }).sort((a, b) => b.focusScore - a.focusScore);

    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'focus',
        input: options,
        ranked,
        recommended: ranked[0] || null,
        rejected: ranked[ranked.length - 1] || null,
        power: this.power
      }
    };
  }
}

export default Calmmind;
export { Calmmind };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Calmmind());
