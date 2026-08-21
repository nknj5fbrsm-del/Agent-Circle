import type { PendingGate } from "@agent-circle/shared";

interface ApprovalDockProps {
  gate: PendingGate | null | undefined;
  onDecision: (decision: "approve" | "reject") => void;
  busy?: boolean;
}

const gateLabels: Record<PendingGate["kind"], string> = {
  spawn_agent: "Neuen Agenten hinzufügen",
  focus_change: "Fokus ändern",
  finish: "Session abschließen",
  continue_limits: "Limits überschreiten",
  continue_cost: "Kostenlimit erhöhen",
};

export function ApprovalDock({ gate, onDecision, busy = false }: ApprovalDockProps) {
  if (!gate) return null;

  return (
    <section className="approval-dock" aria-live="polite">
      <div className="gate-pulse" aria-hidden="true" />
      <div className="gate-copy">
        <span>Freigabe erforderlich · {gateLabels[gate.kind]}</span>
        <strong>{gate.summary}</strong>
      </div>
      <div className="gate-actions">
        <button type="button" className="button-quiet" disabled={busy} onClick={() => onDecision("reject")}>
          Ablehnen
        </button>
        <button type="button" className="button-approve" disabled={busy} onClick={() => onDecision("approve")}>
          OK
        </button>
      </div>
    </section>
  );
}
