import { useEffect } from "react";

/**
 * Monster Brain · React shell
 * Il progetto è 100% frontend statico (HTML/CSS/JS vanilla).
 * Questa shell React serve unicamente a mostrarlo nel preview Emergent
 * tramite un iframe a tutto schermo, mantenendo intatta la struttura
 * dei file originali (vedi /public/monster-brain/).
 *
 * Per l'esecuzione locale su iMac, basta aprire /public/monster-brain/index.html
 * (anche servendo la cartella con `python3 -m http.server`).
 */
function App() {
  useEffect(() => {
    document.title = "Monster Brain · Quadrante Keeper / Macross";
  }, []);

  return (
    <div
      data-testid="monster-brain-shell"
      style={{
        position: "fixed",
        inset: 0,
        background: "#02030a",
        overflow: "hidden",
      }}
    >
      <iframe
        data-testid="monster-brain-iframe"
        title="Monster Brain"
        src="/monster-brain/index.html"
        style={{
          width: "100%",
          height: "100%",
          border: "0",
          display: "block",
        }}
        allow="clipboard-read; clipboard-write; microphone; autoplay"
      />
      <a
        data-testid="download-zip-link"
        href="/monster-brain.zip"
        download="monster-brain.zip"
        style={{
          position: "fixed",
          left: 16,
          bottom: 16,
          padding: "8px 14px",
          background: "rgba(11, 17, 32, 0.85)",
          color: "#f3f4f6",
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 11,
          letterSpacing: "0.12em",
          border: "1px solid rgba(58, 123, 255, 0.6)",
          borderRadius: 999,
          textDecoration: "none",
          backdropFilter: "blur(10px)",
          boxShadow: "0 0 20px rgba(58, 123, 255, 0.35)",
          zIndex: 9999,
        }}
      >
        ⬇ SCARICA ZIP
      </a>
    </div>
  );
}

export default App;
