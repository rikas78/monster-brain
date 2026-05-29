class Spark {
  constructor() {
    this.id = 'S';
    this.name = 'Spark';
    this.role = 'Idee, energia, intuizione';
    this.traits = ['idee', 'intuizione', 'energia', 'ispirazione', 'concept'];
    this.power = 84;
  }

  run(ctx, payload) {
    const p = payload != null ? payload : (ctx && ctx.payload) || {};
    const seed = typeof p === 'string' ? p : (p.text || p.seed || 'idea');
    const ideas = [
      seed + ' → versione minimal',
      seed + ' → versione amplificata',
      seed + ' → versione inversa',
      seed + ' → versione collaborativa',
      seed + ' → versione ironica',
      seed + ' → versione futura'
    ];
    return {
      ok: true,
      data: {
        keeper: this.id,
        action: 'ideate',
        seed,
        ideas,
        count: ideas.length,
        power: this.power
      }
    };
  }
}

export default Spark;
export { Spark };

import { agentsRegistry } from "../agents/registry.js";
agentsRegistry.register(new Spark());
