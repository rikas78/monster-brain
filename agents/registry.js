// agents/registry.js - VERSIONE COMPLETA

export const agentsRegistry = {
    // ⭐ ARCHIVISTA - INTERFACCIA UNICA CON L'UTENTE
    archivist: {
      id: 'archivist',
      type: 'interface',
      name: 'Archivista',
      description: 'Interfaccia conversazionale - IL TUO UNICO INTERLOCUTORE',
      color: 'gold',
      role: 'Parla con te, coordina gli altri agenti',
    },
    
    // 🧠 OVERSEER - ORCHESTRATORE (distribuisce i compiti)
    overseer: {
      id: 'overseer',
      type: 'orchestrator',
      name: 'Overseer',
      description: 'Orchestratore - riceve da Archivista e distribuisce ai Keeper/Evokers',
      color: 'purple',
      role: 'Distribuzione compiti',
    },
    
    // 🔮 KEEPER - 7 MODULI COGNITIVI (eseguono il lavoro)
    analytica: {
      id: 'analytica',
      type: 'keeper',
      name: 'Analytica',
      color: 'blue',
      role: 'logica, analisi, strutture',
    },
    spark: {
      id: 'spark',
      type: 'keeper',
      name: 'Spark',
      color: 'yellow',
      role: 'creatività, idee, concept',
    },
    wildshift: {
      id: 'wildshift',
      type: 'keeper',
      name: 'WildShift',
      color: 'purple',
      role: 'caos creativo, distorsione',
    },
    growflow: {
      id: 'growflow',
      type: 'keeper',
      name: 'GrowFlow',
      color: 'green',
      role: 'evoluzione, miglioramento',
    },
    empathos: {
      id: 'empathos',
      type: 'keeper',
      name: 'Empathos',
      color: 'red',
      role: 'comunicazione umana, tono emotivo',
    },
    calmmind: {
      id: 'calmmind',
      type: 'keeper',
      name: 'CalmMind',
      color: 'cyan',
      role: 'chiarezza, semplificazione',
    },
    orderly: {
      id: 'orderly',
      type: 'keeper',
      name: 'Orderly',
      color: 'black',
      role: 'ordine, struttura, documenti',
    },
    
    // ⚡ EVOKERS - MODULI TECNICI (stile Gundam - predisposti)
    evoker_cad: {
      id: 'evoker_cad',
      type: 'evoker',
      name: 'Evoker-CAD',
      color: 'orange',
      role: 'Disegni tecnici, CAD, 3D, blueprint',
      status: 'predisposto',
    },
    evoker_media: {
      id: 'evoker_media',
      type: 'evoker',
      name: 'Evoker-Media',
      color: 'magenta',
      role: 'Video, montaggio, storyboard, regia',
      status: 'predisposto',
    },
    evoker_photo: {
      id: 'evoker_photo',
      type: 'evoker',
      name: 'Evoker-Photo',
      color: 'coral',
      role: 'Foto, retouch, generazione, composizione',
      status: 'predisposto',
    },
    evoker_audio: {
      id: 'evoker_audio',
      type: 'evoker',
      name: 'Evoker-Audio',
      color: 'teal',
      role: 'Musica, sound design, pattern',
      status: 'predisposto',
    },
    evoker_rover: {
      id: 'evoker_rover',
      type: 'evoker',
      name: 'Evoker-Rover',
      color: 'lime',
      role: 'Robotica, Raspberry, Picard X, missioni',
      status: 'predisposto',
    },
  }