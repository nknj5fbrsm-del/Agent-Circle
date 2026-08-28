import type { SessionStatus } from "@agent-circle/shared";

interface CostBarProps {
  costUsd: number | null;
  tokens: { input: number; output: number };
  softCostUsd: number;
  hardCostUsd: number;
  turnCount: number;
  maxTurns: number;
  status: SessionStatus;
  onPause: () => void;
  onResume?: () => void;
  onStop: () => void;
  onNewSession?: () => void;
  onRevise?: () => void;
}

export function CostBar({
  costUsd,
  tokens,
  softCostUsd,
  hardCostUsd,
  turnCount,
  maxTurns,
  status,
  onPause,
  onResume,
  onStop,
  onNewSession,
  onRevise,
}: CostBarProps) {
  const isPaused = status === "paused" || status === "awaiting_approval";
  const isFinished = status === "done" || status === "error" || status === "limit_reached";

  return (
    <footer className="cost-bar">
      <div className={`cost-metric ${costUsd !== null && costUsd >= softCostUsd ? "cost-warning" : ""}`}>
        <span>Kosten</span>
        <strong>{costUsd === null ? "Kosten unbekannt" : `$${costUsd.toFixed(2)}`}</strong>
        <small>
          Input {tokens.input.toLocaleString("de-DE")} · Output{" "}
          {tokens.output.toLocaleString("de-DE")}
        </small>
        <small>Warnung ${softCostUsd.toFixed(2)} · Stopp ${hardCostUsd.toFixed(2)}</small>
      </div>
      <div className="turn-meter">
        <div>
          <span>Fortschritt</span>
          <strong>{turnCount} / {maxTurns} Züge</strong>
        </div>
        <div className="meter-track">
          <span style={{ width: `${Math.min(100, (turnCount / maxTurns) * 100)}%` }} />
        </div>
      </div>
      <div className="session-actions">
        {isFinished ? (
          <>
            {onRevise && (
              <button className="button-approve" type="button" onClick={onRevise}>
                Revision
              </button>
            )}
            <button className="button-quiet" type="button" onClick={onNewSession}>
              Übersicht
            </button>
          </>
        ) : (
          <>
            <button
              className="button-quiet"
              type="button"
              disabled={status === "awaiting_approval"}
              onClick={isPaused ? onResume : onPause}
            >
              {isPaused ? "Weiter" : "Pause"}
            </button>
            <button className="button-danger" type="button" onClick={onStop}>
              Stopp
            </button>
            <button className="button-quiet" type="button" onClick={onNewSession}>
              Übersicht
            </button>
          </>
        )}
      </div>
    </footer>
  );
}
