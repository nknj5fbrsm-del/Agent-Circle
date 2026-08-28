import { describe, expect, it } from "vitest";
import {
  canProposeSunoFinish,
  canUpdateSunoArtifact,
  canUpdateSunoDecisions,
  canUpdateSunoResult,
  getSunoCreativePhase,
  getSunoTurnType,
  isDecisionLogComplete,
  isSunoSongwritingSession,
  listSunoPackageIssues,
  SUNO_RESULT_TEMPLATE,
} from "./suno-prompt";

const FILLED_DECISIONS = `# Suno Prompt

## Entscheidungen

- **Lyrics-Sprache:** Deutsch — nahbar für Zielgruppe
- **Style-Sprache:** Englisch (Suno Style-Feld)
- **Regie-Sprache:** Deutsch
- **Hook / Titel-Idee:** Inventar der Stille
- **Songform:** Intro · Verse · Chorus · Verse · Chorus · Outro
- **BPM / Feel:** 72 BPM, laid-back R&B groove
- **Vocal / Register:** Mira · Female alto, dry intimate
- **Ending:** sudden cutoff, dry silence
- **Tabus / No-Gos:** Herz-Schmerz-Klischee, generisches „Baby“

## Style Prompt

Studio-quality R&B fused with neo-soul. 72 BPM, laid-back groove. Warm Rhodes chords, soft kick, muted electric guitar, subtle vinyl texture. Female alto, intimate dry vocal, upfront. Mix: punchy, warm low-end, compressed, 3D space.

## Lyrics

[Mira: Female. Alto, dry intimate mix.]

[Verse]
Line

[Outro: Sudden Cut]
[End: Sudden cutoff, dry silence]
`;

describe("suno-prompt", () => {
  it("detects suno sessions by Suno Prompt agent", () => {
    expect(isSunoSongwritingSession([{ name: "Lyrik" }])).toBe(false);
    expect(
      isSunoSongwritingSession([{ name: "Lyrik" }, { name: "Suno Prompt" }])
    ).toBe(true);
  });

  it("provides decision log and artifact sections", () => {
    expect(SUNO_RESULT_TEMPLATE).toContain("## Entscheidungen");
    expect(SUNO_RESULT_TEMPLATE).toContain("## Style Prompt");
    expect(SUNO_RESULT_TEMPLATE).toContain("Lyrics-Sprache");
    expect(SUNO_RESULT_TEMPLATE).toContain("Vocal / Register");
    expect(SUNO_RESULT_TEMPLATE).toContain("Ending");
  });

  it("cycles creative phases for five agents", () => {
    expect(getSunoCreativePhase(0, 5)).toBe("briefing");
    expect(getSunoCreativePhase(4, 5)).toBe("briefing");
    expect(getSunoCreativePhase(5, 5)).toBe("jam");
    expect(getSunoCreativePhase(14, 5)).toBe("jam");
    expect(getSunoCreativePhase(15, 5)).toBe("decision");
    expect(getSunoCreativePhase(19, 5)).toBe("decision");
    expect(getSunoCreativePhase(20, 5)).toBe("fragment");
    expect(getSunoCreativePhase(24, 5)).toBe("fragment");
    expect(getSunoCreativePhase(25, 5)).toBe("assemble");
    expect(getSunoCreativePhase(29, 5)).toBe("assemble");
    expect(getSunoCreativePhase(30, 5)).toBe("review");
  });

  it("assigns turn types in jam cycle", () => {
    expect(getSunoTurnType(5, 5, "Lyrik")).toBe("propose");
    expect(getSunoTurnType(6, 5, "Regie")).toBe("critique");
    expect(getSunoTurnType(7, 5, "Melodie")).toBe("revise");
  });

  it("restricts artifact updates to suno prompt in assemble", () => {
    expect(canUpdateSunoDecisions(15, 5)).toBe(true);
    expect(canUpdateSunoDecisions(5, 5)).toBe(false);
    expect(canUpdateSunoArtifact("Suno Prompt", 25, 5)).toBe(true);
    expect(canUpdateSunoArtifact("Lyrik", 25, 5)).toBe(false);
    expect(canUpdateSunoResult("Lyrik", 16, 5)).toBe(true);
    expect(canUpdateSunoResult("Lyrik", 5, 5)).toBe(false);
  });

  it("validates decision log completeness", () => {
    expect(isDecisionLogComplete(SUNO_RESULT_TEMPLATE)).toBe(false);
    expect(isDecisionLogComplete(FILLED_DECISIONS)).toBe(true);
  });

  it("blocks finish until assemble and decisions are complete", () => {
    expect(canProposeSunoFinish("Suno Prompt", 24, 5, SUNO_RESULT_TEMPLATE)).toBe(
      false
    );
    expect(canProposeSunoFinish("Suno Prompt", 25, 5, SUNO_RESULT_TEMPLATE)).toBe(
      false
    );
    expect(canProposeSunoFinish("Suno Prompt", 25, 5, FILLED_DECISIONS)).toBe(
      true
    );
    expect(canProposeSunoFinish("Lyrik", 25, 5, FILLED_DECISIONS)).toBe(false);
  });

  it("limits review to one critique pass then signoff", () => {
    expect(getSunoTurnType(25, 5, "Lyrik")).toBe("signoff");
    expect(getSunoTurnType(29, 5, "Suno Prompt")).toBe("assemble");
    expect(getSunoTurnType(30, 5, "Lyrik")).toBe("review");
    expect(getSunoTurnType(34, 5, "Suno Prompt")).toBe("assemble");
    expect(getSunoTurnType(35, 5, "Lyrik")).toBe("signoff");
    expect(getSunoTurnType(39, 5, "Suno Prompt")).toBe("review");
  });

  it("blocks repeated suno artifact updates after first review assemble", () => {
    expect(canUpdateSunoArtifact("Suno Prompt", 29, 5)).toBe(true);
    expect(canUpdateSunoArtifact("Suno Prompt", 34, 5)).toBe(true);
    expect(canUpdateSunoArtifact("Suno Prompt", 39, 5)).toBe(false);
    expect(canUpdateSunoArtifact("Suno Prompt", 44, 5)).toBe(false);
  });

  it("flags package format issues for review", () => {
    expect(listSunoPackageIssues(SUNO_RESULT_TEMPLATE).length).toBeGreaterThan(0);
    expect(listSunoPackageIssues(FILLED_DECISIONS)).toEqual([]);
    expect(
      listSunoPackageIssues(`# Suno Prompt

## Entscheidungen

- **Lyrics-Sprache:** DE
- **Hook / Titel-Idee:** x
- **Songform:** V
- **BPM / Feel:** 100
- **Vocal / Register:** A
- **Ending:** fade
- **Tabus / No-Gos:** none

## Style Prompt

This song is about silence.

## Lyrics

[Verse]
Hello
`)
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Style zu kurz/),
        "Style enthält Narrativsatz",
        expect.stringMatching(/Ending-Tag/),
      ])
    );
  });
});
