import { useState } from "react";
import { setAccessToken } from "../auth";

interface AccessGateProps {
  onUnlock: () => void;
}

export function AccessGate({ onUnlock }: AccessGateProps) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tryUnlock = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Bitte Zugangscode eingeben.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/templates", {
        headers: { Authorization: `Bearer ${trimmed}` },
      });
      if (response.status === 401) {
        setError("Zugangscode ungültig.");
        return;
      }
      if (!response.ok) {
        setError("Server nicht erreichbar.");
        return;
      }
      setAccessToken(trimmed);
      onUnlock();
    } catch {
      setError("Verbindung fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="access-gate">
      <section className="access-panel">
        <span className="eyebrow">Agent Circle</span>
        <h1>Zugang</h1>
        <p>Privater Betrieb — gib deinen Zugangscode ein (einmalig, wird lokal gespeichert).</p>
        <label className="field">
          <span>Zugangscode</span>
          <input
            type="password"
            autoComplete="current-password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void tryUnlock(token);
            }}
            placeholder="Dein ACCESS_TOKEN"
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button-primary"
          type="button"
          disabled={busy}
          onClick={() => void tryUnlock(token)}
        >
          {busy ? "Prüfe …" : "Öffnen"}
        </button>
      </section>
    </main>
  );
}
