/* =====================================================
   SIM IS REAL · archivista.js (compatibility shim)
   Lo Archivista originale del Monster Brain è stato
   evoluto nel concetto di "Overseer" (multi-progetto).
   Vedi overseer.js per la logica corrente.
   Questo file resta per non rompere la struttura originale
   del README_SUPER_PROMPT.txt.
   ===================================================== */

(function () {
  "use strict";
  window.Archivista = {
    handle(text, ctx) {
      if (window.Overseer && typeof window.Overseer.reply === "function") {
        const project = {
          name: "Archivio",
          overseer: "Archivista",
          icon: "A",
          color: "#3a7bff",
          type: "main",
          keepers: (ctx && ctx.currentMacross && ctx.currentMacross.keepers) || [],
          macrossCode: (ctx && ctx.currentMacross && ctx.currentMacross.code) || "MACROSS-NULL",
          power: (ctx && ctx.currentMacross && ctx.currentMacross.power) || 0,
          messages: [],
        };
        return { html: window.Overseer.reply(text, project) };
      }
      return { html: "Archivista non disponibile (overseer.js mancante)." };
    }
  };
})();
