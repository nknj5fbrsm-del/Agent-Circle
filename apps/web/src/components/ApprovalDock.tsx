import type { PendingGate } from "@agent-circle/shared";
import { useState } from "react";

interface ApprovalDockProps {
  gate: PendingGate | null | undefined;
  onDecision: (decision: "approve" | "reject", answer?: string) => void;
  busy?: boolean;
}

const gateLabels: Record<PendingGate["kind"], string> = {
  spawn_agent: "Neuen Agenten hinzufügen",
  focus_change: "Fokus ändern",
  finish: "Session abschließen",
  continue_limits: "Limits überschreiten",
  continue_cost: "Kostenlimit erhöhen",
  ask_user: "Frage an dich",
};

function askUserQuestion(gate: PendingGate): string {
  const fromPayload = gate.payload.question;
  if (typeof fromPayload === "string" && fromPayload.trim()) {
    return fromPayload.trim();
  }
  return gate.summary.trim();
}

export function ApprovalDock({ gate, onDecision, busy = false }: ApprovalDockProps) {
  const [answer, setAnswer] = useState("");

  if (!gate) return null;

  if (gate.kind === "ask_user") {
    const question = askUserQuestion(gate);
    const fromAgentName =
      typeof gate.payload.fromAgentName === "string"
        ? gate.payload.fromAgentName
        : "Ein Agent";

    return (
      <section className="approval-dock approval-dock-ask" aria-live="polite">
        <div className="gate-pulse" aria-hidden="true" />
        <div className="gate-copy">
          <span>{gateLabels.ask_user} · {fromAgentName}</span>
          <strong>{question}</strong>
        </div>
        <form
          className="gate-answer-form"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = answer.trim();
            if (!trimmed) return;
            onDecision("approve", trimmed);
            setAnswer("");
          }}
        >
          <textarea
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={3}
            disabled={busy}
            placeholder="Deine Antwort…"
            aria-label="Antwort an das Team"
            autoFocus
          />
          <div className="gate-actions">
            <button
              type="button"
              className="button-quiet"
              disabled={busy}
              onClick={() => onDecision("reject")}
            >
              Überspringen
            </button>
            <button
              type="submit"
              className="button-approve"
              disabled={busy || !answer.trim()}
            >
              Antworten
            </button>
          </div>
        </form>
      </section>
    );
  }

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
