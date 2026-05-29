/**
 * Monster Brain · createChatFolder.js
 *
 * Script Node.js da eseguire IN LOCALE sul tuo iMac (non integrato nel frontend).
 * Crea una cartella per gli artefatti di una chat, con sotto-cartelle organizzate
 * (documenti / disegni / audio / video / export) e un metadata.json.
 *
 * IMPORTANTE:
 *   - Il percorso base `basePath` NON è stato modificato (come da
 *     README_SUPER_PROMPT.txt).
 *   - Lo script è pensato per essere richiamato da terminale, es.:
 *
 *       node createChatFolder.js                       # nome auto = Chat_<timestamp>
 *       node createChatFolder.js "Progetto_Logo"       # nome custom
 *
 *   - Richiede Node 14+ (usa fs/path della libreria standard).
 *
 * STRUTTURA CREATA:
 *   <basePath>/<folderName>/
 *     ├── documenti/
 *     ├── disegni/
 *     ├── audio/
 *     ├── video/
 *     ├── export/
 *     └── metadata.json   (name, created, path)
 */

const fs = require("fs");
const path = require("path");

// Percorso base artefatti — NON modificare (vedi README_SUPER_PROMPT.txt)
const basePath = "/Users/riccardoasti/Desktop/monster-brain/artefatti";

/**
 * Genera un nome cartella valido:
 *  - se chatName è fornito, sostituisce gli spazi con underscore
 *  - altrimenti usa un timestamp ISO sicuro per filesystem
 *
 * @param {string} chatName
 * @returns {string}
 */
function generateFolderName(chatName) {
  if (chatName && chatName.trim() !== "") {
    return chatName.replace(/\s+/g, "_");
  }

  const now = new Date();
  const timestamp = now
    .toISOString()
    .replace(/T/, "_")
    .replace(/\..+/, "")
    .replace(/:/g, "-");

  return `Chat_${timestamp}`;
}

/**
 * Crea la cartella della chat (e le sotto-cartelle) sul filesystem locale.
 * Salva un metadata.json con nome, data di creazione e path completo.
 *
 * @param {string} chatName - Nome della chat (opzionale)
 * @returns {string} fullPath - Percorso assoluto creato
 */
function createChatFolder(chatName = "") {
  const folderName = generateFolderName(chatName);
  const fullPath = path.join(basePath, folderName);

  fs.mkdirSync(fullPath, { recursive: true });

  const subfolders = ["documenti", "disegni", "audio", "video", "export"];
  subfolders.forEach((sub) => {
    fs.mkdirSync(path.join(fullPath, sub), { recursive: true });
  });

  const metadata = {
    name: chatName || folderName,
    created: new Date().toISOString(),
    path: fullPath
  };

  fs.writeFileSync(
    path.join(fullPath, "metadata.json"),
    JSON.stringify(metadata, null, 2)
  );

  console.log("Cartella creata:", fullPath);
  return fullPath;
}

// ---- Esecuzione da CLI ---------------------------------------------------
// Se chiamato come `node createChatFolder.js "nome"`, lo esegue.
if (require.main === module) {
  const arg = process.argv[2] || "";
  createChatFolder(arg);
}

// Esporta per uso programmatico
module.exports = { createChatFolder, generateFolderName };

// Esempi:
//   createChatFolder("Progetto_Logo");
//   createChatFolder();
