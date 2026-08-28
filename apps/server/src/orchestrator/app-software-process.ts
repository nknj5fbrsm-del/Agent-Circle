/** App/Software-Schaffensprozess — User-first, überschaubares UI, optimale UX. */

export const APP_RESULT_TEMPLATE = `# App / Software Spec

## Entscheidungen

- **Nutzerproblem:** (offen)
- **Zielgruppe:** (offen)
- **In-Scope:** (offen)
- **Out-of-Scope:** (offen)
- **Kernjob in ≤3 Schritten:** (offen — First Success)
- **UI-Prinzip:** (offen — eine Hauptaktion pro Screen, sofort erfassbar)
- **Plattform / Constraints:** (offen)
- **No-Gos:** (offen — Feature-Bloat, dunkle Patterns, unnötige Einstellungen)

## User Journey

<!-- Erstnutzung, Schmerzpunkte, First Success — erst in Montage befüllen -->

## UX / Screens

<!-- Wenige Screens, klare Primary Action, schnell überschaubar — erst in Montage -->

## Produkt-Spec

<!-- Nur Anforderungen, die die Journey brauchen — erst in Montage -->

## Technik

<!-- Stack, Datenmodell, Risiken — kurz und umsetzbar — erst in Montage -->
`;

export type AppCreativePhase =
  | "briefing"
  | "jam"
  | "decision"
  | "fragment"
  | "assemble"
  | "review"
  | "revision";

export type AppTurnType =
  | "briefing"
  | "propose"
  | "critique"
  | "revise"
  | "decision"
  | "fragment"
  | "assemble"
  | "review"
  | "signoff";

export function getAppReviewOffset(
  turnCount: number,
  agentCount: number
): number | null {
  const assembleEnd = agentCount * 6;
  if (turnCount < assembleEnd) return null;
  return turnCount - assembleEnd;
}

export function getAppReviewPass(
  turnCount: number,
  agentCount: number
): number | null {
  const offset = getAppReviewOffset(turnCount, agentCount);
  if (offset === null) return null;
  return Math.floor(offset / agentCount);
}

const DECISION_MARKERS = [
  "Nutzerproblem:",
  "Zielgruppe:",
  "In-Scope:",
  "Out-of-Scope:",
  "Kernjob in ≤3 Schritten:",
  "UI-Prinzip:",
  "Plattform / Constraints:",
  "No-Gos:",
] as const;

export const APP_ASSEMBLER_NAME = "Spec-Monteur";

export function isAppSoftwareSession(agents: Array<{ name: string }>): boolean {
  return agents.some((agent) => agent.name === APP_ASSEMBLER_NAME);
}

export function isAppRevisionActive(
  turnCount: number,
  revisionAnchorTurn: number | null | undefined
): boolean {
  return (
    typeof revisionAnchorTurn === "number" && turnCount >= revisionAnchorTurn
  );
}

export function getAppCreativePhase(
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): AppCreativePhase {
  if (isAppRevisionActive(turnCount, revisionAnchorTurn)) {
    return "revision";
  }

  const briefingEnd = agentCount;
  const jamEnd = agentCount * 3;
  const decisionEnd = agentCount * 4;
  const fragmentEnd = agentCount * 5;
  const assembleEnd = agentCount * 6;

  if (turnCount < briefingEnd) return "briefing";
  if (turnCount < jamEnd) return "jam";
  if (turnCount < decisionEnd) return "decision";
  if (turnCount < fragmentEnd) return "fragment";
  if (turnCount < assembleEnd) return "assemble";
  return "review";
}

export function getAppTurnType(
  turnCount: number,
  agentCount: number,
  agentName: string,
  revisionAnchorTurn?: number | null
): AppTurnType {
  const phase = getAppCreativePhase(turnCount, agentCount, revisionAnchorTurn);

  if (phase === "revision") {
    const relative = turnCount - (revisionAnchorTurn ?? 0);
    if (relative < agentCount) return "critique";
    const postCritiquePass = Math.floor((relative - agentCount) / agentCount);
    if (agentName === APP_ASSEMBLER_NAME) {
      return postCritiquePass === 0 ? "assemble" : "review";
    }
    return postCritiquePass === 0 ? "review" : "signoff";
  }

  if (phase === "briefing") return "briefing";

  if (phase === "jam") {
    const cycle = (turnCount - agentCount) % 3;
    if (cycle === 0) return "propose";
    if (cycle === 1) return "critique";
    return "revise";
  }

  if (phase === "decision") return "decision";
  if (phase === "fragment") return "fragment";

  if (phase === "assemble") {
    return agentName === APP_ASSEMBLER_NAME ? "assemble" : "signoff";
  }

  const reviewPass = getAppReviewPass(turnCount, agentCount)!;
  if (agentName === APP_ASSEMBLER_NAME) {
    return reviewPass === 0 ? "assemble" : "review";
  }
  return reviewPass === 0 ? "review" : "signoff";
}

export function isAppDecisionLogComplete(resultMarkdown: string): boolean {
  return listMissingAppDecisionMarkers(resultMarkdown).length === 0;
}

export function listMissingAppDecisionMarkers(
  resultMarkdown: string
): string[] {
  const block = extractDecisionsBlock(resultMarkdown);
  if (!block) return ["## Entscheidungen fehlt"];

  const missing: string[] = [];
  for (const marker of DECISION_MARKERS) {
    const line = block
      .split("\n")
      .find((entry) =>
        normalizeDecisionLine(entry).includes(normalizeDecisionLine(marker))
      );
    if (!line) {
      missing.push(marker.replace(/:$/, ""));
      continue;
    }
    const colon = line.lastIndexOf(":");
    const value = (colon >= 0 ? line.slice(colon + 1) : "")
      .replace(/\*\*/g, "")
      .trim();
    if (!value || isOpenPlaceholder(value)) {
      missing.push(marker.replace(/:$/, ""));
    }
  }
  return missing;
}

function isOpenPlaceholder(value: string): boolean {
  return (
    /^\(offen\b/i.test(value) ||
    value === "—" ||
    value === "-" ||
    /^offen\s*[—\-–]/i.test(value)
  );
}

function normalizeDecisionLine(text: string): string {
  return text
    .replace(/≤/g, "<=")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

function extractDecisionsBlock(resultMarkdown: string): string | null {
  const match = resultMarkdown.match(
    /## Entscheidungen\s*\n([\s\S]*?)(?=\n## |\n*$)/
  );
  return match?.[1]?.trim() ?? null;
}

export function canUpdateAppDecisions(
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): boolean {
  return getAppCreativePhase(turnCount, agentCount, revisionAnchorTurn) === "decision";
}

export function canUpdateAppArtifact(
  agentName: string,
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): boolean {
  if (agentName !== APP_ASSEMBLER_NAME) return false;
  const phase = getAppCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  if (phase === "revision") {
    const relative = turnCount - (revisionAnchorTurn ?? 0);
    if (relative < agentCount) return false;
    const postCritiquePass = Math.floor((relative - agentCount) / agentCount);
    return postCritiquePass === 0;
  }
  if (phase === "assemble") return true;
  if (phase === "review") {
    return getAppReviewPass(turnCount, agentCount) === 0;
  }
  return false;
}

export function canUpdateAppResult(
  agentName: string,
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): boolean {
  return (
    canUpdateAppDecisions(turnCount, agentCount, revisionAnchorTurn) ||
    canUpdateAppArtifact(agentName, turnCount, agentCount, revisionAnchorTurn)
  );
}

export function canProposeAppFinish(
  agentName: string,
  turnCount: number,
  agentCount: number,
  resultMarkdown: string,
  hasResultInSameOutput = false,
  revisionAnchorTurn?: number | null
): boolean {
  const phase = getAppCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  if (agentName !== APP_ASSEMBLER_NAME) return false;
  if (hasResultInSameOutput) return false;
  if (!isAppDecisionLogComplete(resultMarkdown)) return false;

  if (phase === "revision") {
    const relative = turnCount - (revisionAnchorTurn ?? 0);
    return relative >= agentCount;
  }

  return (
    (phase === "assemble" || phase === "review") &&
    turnCount >= agentCount * 5
  );
}

export const APP_CREATIVE_PROCESS = [
  "SCHAFFENSPROZESS — Produktteam mit Reibung: brauchbare Spec, nicht generische Feature-Listen.",
  "VERBOTEN: reines Lob ohne neuen Inhalt. Jeder Beitrag liefert Neuigkeit, Kritik oder eine Frage.",
  "Kritik-Züge: mindestens 1 konkreter Einwand UND 1 Nachfrage an ein benanntes Mitglied.",
  "QUALITÄTSANKER: schnell überschaubares UI, optimale UX, First Success in ≤3 Schritten.",
  "Blocker: zu viele Screens/Optionen, unklarer Kernjob, Feature-Bloat, dunkle Patterns, generisches MVP-Gerede.",
  "Diskussion im Verlauf auf Deutsch.",
].join("\n");

export const APP_SESSION_INSTRUCTIONS = [
  "APP / SOFTWARE — Am Ende ein brauchbares Spec-Paket:",
  "1) ## Entscheidungen — Problem, Zielgruppe, Scope, Kernjob ≤3 Schritte, UI-Prinzip, Constraints, No-Gos",
  "2) ## User Journey — Erstnutzung und Schmerzpunkte",
  "3) ## UX / Screens — wenige Screens, eine Primary Action, sofort erfassbar",
  "4) ## Produkt-Spec — nur was die Journey braucht",
  "5) ## Technik — kurz, umsetzbar",
  "",
  APP_CREATIVE_PROCESS,
].join("\n");

export function getAppPhaseInstructions(
  turnCount: number,
  agentCount: number,
  agentName: string,
  revisionAnchorTurn?: number | null,
  revisionBrief?: string | null
): string {
  const phase = getAppCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  const turnType = getAppTurnType(
    turnCount,
    agentCount,
    agentName,
    revisionAnchorTurn
  );
  const round = Math.floor(turnCount / agentCount) + 1;

  const phaseLabel: Record<AppCreativePhase, string> = {
    briefing: "Briefing",
    jam: "Ideenstreit",
    decision: "Entscheidung",
    fragment: "Fragmente",
    assemble: "Montage",
    review: "Review",
    revision: "Revision",
  };

  const briefNote = revisionBrief?.trim()
    ? ` Änderungswünsche: ${revisionBrief.trim()}`
    : "";
  const base = `Phase ${phaseLabel[phase]} · Runde ${round} · Zug-Typ ${turnType}.${briefNote}`;

  if (phase === "revision") {
    if (turnType === "critique") {
      return `${base} Bestehendes Spec bleibt Basis. Prüfe die Änderungswünsche: konkrete Lücken, Risiken, UX-Probleme. Kein result.`;
    }
    if (agentName === APP_ASSEMBLER_NAME) {
      return `${base} Arbeite die Änderungswünsche ins bestehende Spec ein (JSON result+message, OHNE finish). Späterer Zug: nur finish ohne result.`;
    }
    return `${base} Review der Revision im Fließtext. KEIN finish — nur Spec-Monteur.`;
  }

  switch (turnType) {
    case "briefing":
      return `${base} Pflichtfragen: Nutzerproblem, Zielgruppe, First Success (≤3 Schritte), UI-Übersichtlichkeit, Constraints, No-Gos. Kein JSON, kein result, kein finish. Mindestens eine Frage ans Team.`;
    case "propose":
      return `${base} Ein konkreter Vorschlag (Scope-Schnitt, Flow oder Screen-Idee) — kein vollständiges Spec. Kein result.`;
    case "critique":
      return `${base} NUR Kritik: Einwand + Nachfrage. Prüfe Übersichtlichkeit, zu viele Optionen, unklaren Kernjob. Kein result.`;
    case "revise":
      return `${base} Überarbeite nur auf Basis der letzten Kritik — was ändert sich und warum? Kein result.`;
    case "decision":
      return `${base} ## Entscheidungen verbindlich füllen (JSON result + message). Keine „(offen)“-Felder.`;
    case "fragment":
      return `${base} Nur dein Rollen-Fragment im Verlauf (Produkt/Nutzer/UX/Technik). Kein finales Spec, kein result.`;
    case "assemble":
      return `${base} Du allein schreibst das finale Spec-Paket als JSON mit result+message — OHNE gate.finish. Wenn das Paket steht: in einem SPÄTEREN Zug nur finish (gate+summary+message, KEIN result). Nur Spec-Monteur darf finish.`;
    case "review":
      if (agentName === APP_ASSEMBLER_NAME) {
        const reviewPass = getAppReviewPass(turnCount, agentCount);
        if (reviewPass !== null && reviewPass >= 1) {
          return `${base} Pflicht: Session abschließen — nur finish-JSON ohne result. Kein weiteres result.`;
        }
        return `${base} Review oder: wenn Spec fertig und Entscheidungen komplett — nur finish-JSON ohne result. Nie finish+result zusammen.`;
      }
      return `${base} Nur Review im Fließtext (konkrete Mängel oder kurze Zustimmung). KEIN finish-Gate — das darf nur Spec-Monteur.`;
    case "signoff":
      return `${base} Montage/Review abgeschlossen — KEINE neuen Einwände. Max. 2 Sätze Freigabe oder „Keine Anmerkungen“. Kein result, kein finish.`;
    default:
      return base;
  }
}

export function getAppAgentInstructions(agentName: string): string | null {
  switch (agentName) {
    case "Produkt":
      return "Product Owner — Nutzerproblem, Scope, Erfolgskriterium. In Kritik: Scope Creep und fehlende Priorität hinterfragen.";
    case "Nutzer:in":
      return "User-Perspektive — Erstnutzung, Frustration, Klarheit. In JEDEM Kritik-Zug: „Würde ich das verstehen?“ Blockiert Verwirrung und zu viele Optionen.";
    case "UX":
      return "UX/UI — schnell überschaubares UI, eine Primary Action pro Screen, kurze Flows. In Kritik: zu viele Screens, schwache Hierarchie, schlechte First Success.";
    case "Technik":
      return "Architekt:in — Machbarkeit ohne UX zu opfern. In Kritik: Overengineering und Features ohne Journey-Bezug.";
    case "Spec-Monteur":
      return "Spec-Monteur — schreibt das finale Spec erst in Montage/Review. Vorher: Kritik, Fragen, Entscheidungs-JSON in Decision-Phase.";
    default:
      return null;
  }
}

export function getAppTurnTypeHint(
  turnType: AppTurnType,
  agentName: string
): string | null {
  if (
    turnType === "critique" &&
    (agentName === "Nutzer:in" || agentName === "UX")
  ) {
    return `Als ${agentName} MUSST du Übersichtlichkeit/First Success hart prüfen — Einwand + Frage, kein Durchwinken.`;
  }
  if (turnType === "critique") {
    return "Kritik-Zug: Einwand + Frage Pflicht. Lob allein ungültig.";
  }
  if (turnType === "propose" && agentName === "UX") {
    return "Max. ein Flow oder 2–3 Screens skizzieren — keine riesige Sitemap.";
  }
  if (turnType === "signoff") {
    return "Freigabe-Zug: keine neuen Blocker — nur kurze Zustimmung.";
  }
  if (turnType === "review" && agentName === APP_ASSEMBLER_NAME) {
    return "Wenn die Spec steht: finish ohne result. Kein erneutes Montage-JSON.";
  }
  return null;
}
