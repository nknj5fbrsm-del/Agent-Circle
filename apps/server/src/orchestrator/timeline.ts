export interface TimelineSource {
  message: string | null;
  gateSummary: string | null;
  resultApplied: boolean;
  rawText: string;
}

export function resolveTimelineBody(source: TimelineSource): string {
  if (source.message?.trim()) {
    return source.message.trim();
  }
  if (source.gateSummary?.trim()) {
    return source.gateSummary.trim();
  }
  if (source.resultApplied) {
    return "Ergebnis-Dokument aktualisiert.";
  }
  const trimmed = source.rawText.trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  return "Beitrag ohne Text.";
}

export function resolveTimelineType(
  hasGate: boolean,
  resultApplied: boolean
): "idea" | "decision" {
  if (hasGate || resultApplied) {
    return "decision";
  }
  return "idea";
}
