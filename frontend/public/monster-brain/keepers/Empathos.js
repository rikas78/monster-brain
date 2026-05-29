class Empathos {
  constructor() {
    this.id = 'E';
    this.name = 'Empathos';
    this.role = 'Empatia, comunicazione, relazione';
    this.traits = ['empatia', 'comunicazione', 'tono', 'relazione', 'storytelling'];
    this.power = 87;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    const text = typeof p === 'string' ? p : (p.text || '');
    const audience = (p && p.audience) || 'generico';

    let tone = 'neutro';
    if (/[!?]{2,}|URGENTE|SUBITO/.test(text)) tone = 'intenso';
    else if (/\.{3}|forse|magari|non so/i.test(text)) tone = 'incerto';
    else if (/grazie|prego|cortesemente|gentilmente/i.test(text)) tone = 'cortese';
    else if (/!/.test(text)) tone = 'energico';

    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'empathize',
        input: text,
        audience,
        toneDetected: tone,
        reframed: 'Verso ' + audience + ': ' + text,
        suggestions: [
          'Apri con un riconoscimento del punto di vista altrui',
          'Usa "noi" invece di "voi" dove possibile',
          'Chiudi con un invito all\'azione concreto',
          'Evita imperativi diretti, preferisci domande aperte'
        ],
        power: this.power
      }
    };
  }
}

export default Empathos;
export { Empathos };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Empathos());
