import type { GateKind } from "@agent-circle/shared";
import { extractJsonStringField } from "./json-parse";

export interface FinishCheckInput {
  agentName: string;
  assemblerName: string;
  turnCount: number;
  agentCount: number;
  resultMarkdown: string;
  /** True only when result is still pending in the same payload and was NOT applied this turn. */
  hasUnappliedResultBundle: boolean;
  isDecisionLogComplete: (markdown: string) => boolean;
  listMissingMarkers: (markdown: string) => string[];
  getPhase: (turnCount: number, agentCount: number) => string;
  revisionAnchorTurn?: number | null;
}

export type FinishBlockReason =
  | "wrong_agent"
  | "too_early"
  | "result_bundled"
  | "decisions_incomplete"
  | null;

export function evaluateStructuredFinish(
  input: FinishCheckInput
): { allowed: boolean; reason: FinishBlockReason; detail: string | null } {
  if (input.agentName !== input.assemblerName) {
    return {
      allowed: false,
      reason: "wrong_agent",
      detail: `Nur ${input.assemblerName} darf finish vorschlagen. Andere Rollen: Review im Fließtext, kein Gate.`,
    };
  }

  const phase = input.getPhase(input.turnCount, input.agentCount);
  let phaseReady = false;

  if (phase === "revision") {
    const relative =
      input.turnCount - (input.revisionAnchorTurn ?? input.turnCount);
    phaseReady = relative >= input.agentCount;
  } else {
    phaseReady =
      (phase === "assemble" || phase === "review") &&
      input.turnCount >= input.agentCount * 5;
  }

  if (!phaseReady) {
    return {
      allowed: false,
      reason: "too_early",
      detail:
        "Finish ist erst in Montage/Review (oder Revision nach Kritik-Runde) erlaubt. Bitte weiterarbeiten, kein finish.",
    };
  }

  if (input.hasUnappliedResultBundle) {
    return {
      allowed: false,
      reason: "result_bundled",
      detail:
        "Finish und result zusammen, aber result konnte nicht übernommen werden. Spec als gültiges JSON (result+message, ohne fence-Fehler) schreiben, danach finish ohne result.",
    };
  }

  if (!input.isDecisionLogComplete(input.resultMarkdown)) {
    const missing = input.listMissingMarkers(input.resultMarkdown);
    const list =
      missing.length > 0 ? missing.join(", ") : "unbekannte Felder";
    return {
      allowed: false,
      reason: "decisions_incomplete",
      detail: `Finish abgelehnt: Entscheidungslog unvollständig (${list}). Spec-Monteur: result mit befülltem ## Entscheidungen schreiben (ohne finish), danach finish ohne result.`,
    };
  }

  return { allowed: true, reason: null, detail: null };
}

/** Recover finish intent when full JSON.parse fails (often due to broken result markdown). */
export function extractFinishIntent(text: string): {
  gate: "finish";
  summary: string;
  payload: Record<string, unknown>;
  message: string | null;
} | null {
  if (!/"gate"\s*:\s*"finish"/i.test(text)) {
    return null;
  }
  const summary = extractJsonStringField(text, "summary");
  if (!summary) {
    return null;
  }
  return {
    gate: "finish",
    summary,
    payload: {},
    message: extractJsonStringField(text, "message"),
  };
}

export function isFinishGateKind(kind: GateKind | string): boolean {
  return kind === "finish";
}
