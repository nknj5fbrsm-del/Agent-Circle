/** Suno V5.5 + kreativer Schaffensprozess (Band/Proberaum). */

export const SUNO_RESULT_TEMPLATE = `# Suno Prompt

## Entscheidungen

- **Lyrics-Sprache:** (offen — DE, EN oder Mix; begründen)
- **Style-Sprache:** Englisch (Suno Style-Feld)
- **Regie-Sprache:** (offen — meist Deutsch oder Englisch)
- **Hook / Titel-Idee:** (offen)
- **Songform:** (offen — z. B. Intro · Verse · Chorus · …)
- **BPM / Feel:** (offen)
- **Vocal / Register:** (offen — Name + Geschlecht/Register, z. B. Erik · Male baritone; oder instrumental)
- **Ending:** (offen — sudden cut / dry silence / fade — verbindlich)
- **Tabus / No-Gos:** (offen — Klischees, Sounds, Themen)

## Style Prompt

<!-- Englisch, 220–280 Zeichen; L1–L5 + Mix-Footer; erst in Montage-Phase befüllen -->

## Lyrics

<!-- Optional einmalig Named Voice [Name: …]; pro Sektion max. 1 Regie-Zeile; Gesang ohne [ ]; Ending-Tag; erst in Montage -->
`;

export type SunoCreativePhase =
  | "briefing"
  | "jam"
  | "decision"
  | "fragment"
  | "assemble"
  | "review"
  | "revision";

export type SunoTurnType =
  | "briefing"
  | "propose"
  | "critique"
  | "revise"
  | "decision"
  | "fragment"
  | "assemble"
  | "review"
  | "signoff";

export const SUNO_ASSEMBLER_NAME = "Suno Prompt";

export function getSunoReviewOffset(
  turnCount: number,
  agentCount: number
): number | null {
  const assembleEnd = agentCount * 6;
  if (turnCount < assembleEnd) return null;
  return turnCount - assembleEnd;
}

export function getSunoReviewPass(
  turnCount: number,
  agentCount: number
): number | null {
  const offset = getSunoReviewOffset(turnCount, agentCount);
  if (offset === null) return null;
  return Math.floor(offset / agentCount);
}

const DECISION_MARKERS = [
  "Lyrics-Sprache:",
  "Hook / Titel-Idee:",
  "Songform:",
  "BPM / Feel:",
  "Vocal / Register:",
  "Ending:",
  "Tabus / No-Gos:",
] as const;

export function isSunoSongwritingSession(
  agents: Array<{ name: string }>
): boolean {
  return agents.some((agent) => agent.name === "Suno Prompt");
}

export function isSunoRevisionActive(
  turnCount: number,
  revisionAnchorTurn: number | null | undefined
): boolean {
  return (
    typeof revisionAnchorTurn === "number" && turnCount >= revisionAnchorTurn
  );
}

export function getSunoCreativePhase(
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): SunoCreativePhase {
  if (isSunoRevisionActive(turnCount, revisionAnchorTurn)) {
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

export function getSunoTurnType(
  turnCount: number,
  agentCount: number,
  agentName: string,
  revisionAnchorTurn?: number | null
): SunoTurnType {
  const phase = getSunoCreativePhase(turnCount, agentCount, revisionAnchorTurn);

  if (phase === "revision") {
    const relative = turnCount - (revisionAnchorTurn ?? 0);
    if (relative < agentCount) return "critique";
    const postCritiquePass = Math.floor((relative - agentCount) / agentCount);
    if (agentName === SUNO_ASSEMBLER_NAME) {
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
    return agentName === SUNO_ASSEMBLER_NAME ? "assemble" : "signoff";
  }

  const reviewPass = getSunoReviewPass(turnCount, agentCount)!;
  if (agentName === SUNO_ASSEMBLER_NAME) {
    return reviewPass === 0 ? "assemble" : "review";
  }
  return reviewPass === 0 ? "review" : "signoff";
}

export function isDecisionLogComplete(resultMarkdown: string): boolean {
  return listMissingSunoDecisionMarkers(resultMarkdown).length === 0;
}

export function listMissingSunoDecisionMarkers(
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

export function canUpdateSunoDecisions(
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): boolean {
  const phase = getSunoCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  return phase === "decision";
}

export function canUpdateSunoArtifact(
  agentName: string,
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): boolean {
  if (agentName !== "Suno Prompt") return false;
  const phase = getSunoCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  if (phase === "revision") {
    const relative = turnCount - (revisionAnchorTurn ?? 0);
    if (relative < agentCount) return false;
    const postCritiquePass = Math.floor((relative - agentCount) / agentCount);
    return postCritiquePass === 0;
  }
  if (phase === "assemble") return true;
  if (phase === "review") {
    return getSunoReviewPass(turnCount, agentCount) === 0;
  }
  return false;
}

export function canUpdateSunoResult(
  agentName: string,
  turnCount: number,
  agentCount: number,
  revisionAnchorTurn?: number | null
): boolean {
  return (
    canUpdateSunoDecisions(turnCount, agentCount, revisionAnchorTurn) ||
    canUpdateSunoArtifact(agentName, turnCount, agentCount, revisionAnchorTurn)
  );
}

export function canProposeSunoFinish(
  agentName: string,
  turnCount: number,
  agentCount: number,
  resultMarkdown: string,
  hasResultInSameOutput = false,
  revisionAnchorTurn?: number | null
): boolean {
  if (agentName !== "Suno Prompt") return false;
  if (hasResultInSameOutput) return false;
  if (!isDecisionLogComplete(resultMarkdown)) return false;

  const phase = getSunoCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  if (phase === "revision") {
    const relative = turnCount - (revisionAnchorTurn ?? 0);
    return relative >= agentCount;
  }

  return (
    (phase === "assemble" || phase === "review") &&
    turnCount >= agentCount * 5
  );
}

/** @deprecated use getSunoCreativePhase */
export function getSunoJamPhase(
  turnCount: number,
  agentCount: number
): "jam" | "draft" | "finalize" {
  const phase = getSunoCreativePhase(turnCount, agentCount);
  if (phase === "briefing" || phase === "jam") return "jam";
  if (phase === "decision" || phase === "fragment") return "draft";
  return "finalize";
}

export const SUNO_CREATIVE_PROCESS = [
  "SCHAFFENSPROZESS — Ihr seid eine Band im Proberaum. Ziel: streitbare, begründete Entscheidungen, nicht harmonisches Abnicken.",
  "VERBOTEN: reines Lob ohne neuen Inhalt („stark“, „geil“, „liebe die Idee“ ohne Konsequenz). Jeder Beitrag muss entweder etwas Neues liefern, kritisieren oder eine Frage stellen.",
  "Pflicht in Kritik-Zügen: mindestens 1 konkreter Einwand UND 1 Nachfrage an ein benanntes Bandmitglied.",
  "Sprache DE/EN ist ein Streitpunkt: Lyrics-Sprache, Regie-Sprache und ob Code-Switching gewollt ist, müssen in ## Entscheidungen begründet werden — nicht stillschweigend mischen.",
  "Style-Prompt bleibt Englisch (Suno); Diskussion im Verlauf auf Deutsch.",
  "LYRICS-STIL: kurz, bildhaft, subtextstark — keine Leitartikel-Reime, keine Slogan-/Plakat-Zeilen. Zeigen statt Behaupten.",
].join("\n");

export const SUNO_FORMAT_RULES = [
  "FORMAT-HYBRID (Style dicht wie Studio-Prompt, Lyrics knapp):",
  "Style = globale Wahrheit (BPM, Kernbesetzung, Vocal-Staging, Mix). Regie [ ] = nur Sektions-Scaffolding + Dynamikwechsel — kein zweites Genre, keine Wiederholung aller Style-Tags pro Strophe.",
  "Style-Prompt (Englisch, 220–280 Zeichen, L1–L5 + Mix-Footer): L1 Qualitäts-Opener + Genre/Fusion („Studio-quality X fused with Y“) · L2 BPM+Feel+konkrete Instrumente · L3 Vocals (oder weglassen wenn instrumental) · L4 Dynamik/Atmosphäre · L5 Mix-Footer (z. B. Mix: punchy, dry, compressed).",
  "VERBOTEN im Style-Feld: Narrativsätze („This song is about…“), vage Buzzwords allein (epic, awesome, radio-ready ohne Technik).",
  "Lyrics: optional einmalig Named Voice am Anfang [Name: Male/Female. Register, Timbre…]; Sektions-Tags [Verse 1: Name] konsistent; pro Sektion max. 1 Regie-Zeile; Gesang ohne [ ]; Leerzeile = Atem/Pacing; Ending-Tag Pflicht ([End: Sudden cutoff, dry silence] o. ä. laut ## Entscheidungen).",
  "Gear-Namen (Moog, Tempest…) sparsam — nur wenn sie den Sound schärfen, nicht in jeder Regie-Zeile.",
].join("\n");

export const SUNO_SESSION_INSTRUCTIONS = [
  "SONGWRITING / SUNO — Am Ende ein copy-ready Paket:",
  "1) ## Entscheidungen — Weichen inkl. Vocal/Register und Ending",
  "2) ## Style Prompt — Englisch, 220–280 Zeichen, L1–L5 + Mix-Footer",
  "3) ## Lyrics — knappe Zeilen; Regie in [ ]; Gesang ohne Klammern; klares Ending",
  "",
  SUNO_CREATIVE_PROCESS,
  "",
  SUNO_FORMAT_RULES,
].join("\n");

export function getSunoPhaseInstructions(
  turnCount: number,
  agentCount: number,
  agentName: string,
  revisionAnchorTurn?: number | null,
  revisionBrief?: string | null
): string {
  const phase = getSunoCreativePhase(turnCount, agentCount, revisionAnchorTurn);
  const turnType = getSunoTurnType(
    turnCount,
    agentCount,
    agentName,
    revisionAnchorTurn
  );
  const round = Math.floor(turnCount / agentCount) + 1;

  const phaseLabel: Record<SunoCreativePhase, string> = {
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
  const base = `Phase ${phaseLabel[phase]} · Band-Runde ${round} · Zug-Typ ${turnType}.${briefNote}`;

  if (phase === "revision") {
    if (turnType === "critique") {
      return `${base} Bestehendes Suno-Paket bleibt Basis. Prüfe die Änderungswünsche hart. Kein result.`;
    }
    if (agentName === "Suno Prompt") {
      return `${base} Arbeite die Änderungswünsche ins bestehende Paket ein (JSON result+message, OHNE finish). Späterer Zug: nur finish ohne result.`;
    }
    return `${base} Review der Revision im Fließtext. KEIN finish — nur Suno Prompt.`;
  }

  switch (turnType) {
    case "briefing":
      return `${base} Beantworte Pflichtfragen: Thema/Stimmung, Lyrics DE oder EN (begründet), Songform, BPM-Feel, Vocal/Register, Ending-Typ, Tabus/Klischees. Kein JSON, kein result, kein finish. Stelle mindestens eine Frage ans Team.`;
    case "propose":
      return `${base} Maximal Hook + 4 knappe Zeilen oder ein Strukturvorschlag. Kein Volllied, keine Slogan-Rhetorik. Kein result.`;
    case "critique":
      return `${base} NUR Kritik: mindestens 1 Einwand + 1 Nachfrage an ein benanntes Mitglied. Keine neuen Vorschläge, kein Lob ohne Substanz. Kein result.`;
    case "revise":
      return `${base} Überarbeite NUR auf Basis der letzten Kritik — zeige, was du änderst und warum. Kein result.`;
    case "decision":
      return `${base} Trage verbindliche Entscheidungen in ## Entscheidungen ein (JSON mit result = vollständiges Dokument, message = Begründung im Verlauf). Alle Felder inkl. Vocal/Register und Ending befüllen — keine „(offen)“.`;
    case "fragment":
      return `${base} Liefere NUR dein Rollen-Fragment im Verlauf (kurze Lyrik-Zeilen / sparsame Regie-Skeleton / Melodie-Skizze). Kein finales Suno-Paket, kein result.`;
    case "assemble":
      return `${base} Du allein schreibst das finale Suno-Paket als JSON mit result+message — OHNE gate.finish. Style: 220–280 Zeichen L1–L5+Mix, messbare Deskriptoren, kein Narrativ. Lyrics: optional Named Voice einmalig; pro Sektion max. 1 Regie-Zeile; knappe gesungene Zeilen; Ending-Tag laut Entscheidungen. Späterer Zug: nur finish (ohne result).`;
    case "review":
      if (agentName === SUNO_ASSEMBLER_NAME) {
        const reviewPass = getSunoReviewPass(turnCount, agentCount);
        if (reviewPass !== null && reviewPass >= 1) {
          return `${base} Pflicht: Session abschließen — nur finish-JSON {"gate":"finish","summary":"…","payload":{},"message":"…"} ohne result. Kein weiteres result.`;
        }
        return `${base} Prüfe Style↔Regie-Konsistenz (BPM/Vocals/Ending) und Zeichenlänge 220–280. Bei Bedarf einmal nachziehen (result), sonst finish ohne result. Nie finish+result zusammen.`;
      }
      return `${base} Review-Fokus: Style↔Regie-Widersprüche, Ending vorhanden, Lyrics plakativ/zu lang? Keine endlose Wortwahl-Feinarbeit. KEIN finish-Gate — nur Suno Prompt.`;
    case "signoff":
      return `${base} Montage/Review abgeschlossen — KEINE neuen Einwände oder Korrekturen. Max. 2 Sätze Freigabe oder „Keine Anmerkungen“. Kein result, kein finish.`;
    default:
      return base;
  }
}

export function getSunoAgentInstructions(agentName: string): string | null {
  switch (agentName) {
    case "Lyrik":
      return "Lyriker:in — kurze, bildhafte Zeilen ohne [ ]; Subtext statt Slogan. In Kritik: Klischee, Plakat-Rhetorik, Reim und Lyrics-Sprache hinterfragen.";
    case "Regie":
      return "Regie — sparsame [ ]-Tags: Sektion + max. 1 Dynamikhinweis; Style nicht wiederholen. In Kritik: Überladung, Style↔Regie-Widerspruch, fehlendes Ending hinterfragen.";
    case "Melodie":
      return "Komposition — Songform, BPM, Feel, Spannungsbögen. In Kritik: Tempo, Form und Chorus-Payoff challengen.";
    case "Produzent:in":
      return "Produzent:in — Qualitätswächter:in. Prüfe Style-Länge 220–280, L1–L5, Ending-Tag, Suno-Singbarkeit. Blockiere Plakat-Lyrics und Style↔Regie-Brüche.";
    case "Suno Prompt":
      return "Suno-Monteur — montiert Style+Lyrics erst in Montage/Review. Style: L1–L5+Mix, 220–280 Zeichen. Lyrics: Named Voice optional einmalig, Regie sparsam, Ending Pflicht. Vorher: Kritik/Fragen oder Entscheidungs-JSON.";
    default:
      return null;
  }
}

export function extractStylePromptBlock(resultMarkdown: string): string | null {
  const match = resultMarkdown.match(
    /## Style Prompt\s*\n([\s\S]*?)(?=\n## |\n*$)/
  );
  if (!match) return null;
  return match[1]
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
}

export function listSunoPackageIssues(resultMarkdown: string): string[] {
  const issues: string[] = [];
  const style = extractStylePromptBlock(resultMarkdown);
  if (!style) {
    issues.push("Style Prompt fehlt oder leer");
  } else {
    const length = style.length;
    if (length < 180) issues.push(`Style zu kurz (${length} Zeichen, Ziel 220–280)`);
    if (length > 320) issues.push(`Style zu lang (${length} Zeichen, Ziel 220–280)`);
    if (/this song is about/i.test(style)) {
      issues.push("Style enthält Narrativsatz");
    }
  }

  const lyricsMatch = resultMarkdown.match(
    /## Lyrics\s*\n([\s\S]*?)(?=\n## |\n*$)/
  );
  const lyrics = lyricsMatch?.[1]?.trim() ?? "";
  if (!lyrics || lyrics.startsWith("<!--")) {
    issues.push("Lyrics fehlen oder leer");
  } else if (
    !/\[End[:\]]/i.test(lyrics) &&
    !/\[Outro[^\]]*Sudden/i.test(lyrics) &&
    !/sudden cut/i.test(lyrics)
  ) {
    issues.push("Ending-Tag in Lyrics unklar (sudden cut / End)");
  }

  return issues;
}

export function getSunoTurnTypeHint(
  turnType: SunoTurnType,
  agentName: string
): string | null {
  if (turnType === "critique" && agentName === "Produzent:in") {
    return "Als Produzent:in MUSST du in diesem Zug mindestens einen harten Einwand und eine klärende Frage stellen — kein Durchwinken.";
  }
  if (turnType === "critique") {
    return "Kritik-Zug: Einwand + Frage sind Pflicht. Lob allein ist ungültig.";
  }
  if (turnType === "propose" && agentName === "Lyrik") {
    return "Max. Hook + 4 knappe Zeilen — kein kompletter Song, keine Slogan-Rhetorik.";
  }
  if (turnType === "signoff") {
    return "Freigabe-Zug: keine neuen Blocker — nur kurze Zustimmung oder Stillschweigen.";
  }
  if (turnType === "review" && agentName === SUNO_ASSEMBLER_NAME) {
    return "Prüfe Style-Länge/L1–L5 und Ending; wenn ok: finish ohne result. Kein erneutes Montage-JSON außer bei klarem Formatbruch.";
  }
  if (turnType === "review") {
    return "Review: Style↔Regie, Ending, Plakat-Lyrics — keine Mikro-Wortwahl-Schleife.";
  }
  return null;
}
