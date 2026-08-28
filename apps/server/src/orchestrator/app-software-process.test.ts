import { describe, expect, it } from "vitest";
import {
  APP_RESULT_TEMPLATE,
  canProposeAppFinish,
  canUpdateAppArtifact,
  canUpdateAppDecisions,
  canUpdateAppResult,
  getAppCreativePhase,
  getAppTurnType,
  isAppDecisionLogComplete,
  isAppSoftwareSession,
} from "./app-software-process";

const FILLED_DECISIONS = `# App / Software Spec

## Entscheidungen

- **Nutzerproblem:** Pendler verlieren den Überblick über Abfahrten
- **Zielgruppe:** Berufspendler 25–45
- **In-Scope:** Live-Abfahrten, Favoriten, Push 5 Min vorher
- **Out-of-Scope:** Ticketkauf, Social Feed
- **Kernjob in ≤3 Schritten:** App öffnen → Linie wählen → nächste Abfahrt sehen
- **UI-Prinzip:** Eine Primary Action pro Screen, Start zeigt nächste Abfahrt
- **Plattform / Constraints:** iOS/Android, Offline-Cache 24h
- **No-Gos:** Feature-Bloat, dunkle Patterns, Einstellungs-Friedhof

## User Journey

…

## UX / Screens

…

## Produkt-Spec

…

## Technik

…
`;

describe("app-software-process", () => {
  it("detects sessions by Spec-Monteur", () => {
    expect(isAppSoftwareSession([{ name: "Produkt" }])).toBe(false);
    expect(
      isAppSoftwareSession([{ name: "Produkt" }, { name: "Spec-Monteur" }])
    ).toBe(true);
  });

  it("seeds decision and artifact sections", () => {
    expect(APP_RESULT_TEMPLATE).toContain("## Entscheidungen");
    expect(APP_RESULT_TEMPLATE).toContain("## User Journey");
    expect(APP_RESULT_TEMPLATE).toContain("## UX / Screens");
    expect(APP_RESULT_TEMPLATE).toContain("Kernjob in ≤3 Schritten");
  });

  it("cycles creative phases for five agents", () => {
    expect(getAppCreativePhase(0, 5)).toBe("briefing");
    expect(getAppCreativePhase(5, 5)).toBe("jam");
    expect(getAppCreativePhase(15, 5)).toBe("decision");
    expect(getAppCreativePhase(20, 5)).toBe("fragment");
    expect(getAppCreativePhase(25, 5)).toBe("assemble");
    expect(getAppCreativePhase(30, 5)).toBe("review");
  });

  it("assigns jam turn types", () => {
    expect(getAppTurnType(5, 5, "Produkt")).toBe("propose");
    expect(getAppTurnType(6, 5, "Nutzer:in")).toBe("critique");
    expect(getAppTurnType(7, 5, "UX")).toBe("revise");
  });

  it("restricts result writes by phase", () => {
    expect(canUpdateAppDecisions(15, 5)).toBe(true);
    expect(canUpdateAppArtifact("Spec-Monteur", 25, 5)).toBe(true);
    expect(canUpdateAppArtifact("UX", 25, 5)).toBe(false);
    expect(canUpdateAppResult("Produkt", 16, 5)).toBe(true);
    expect(canUpdateAppResult("Produkt", 5, 5)).toBe(false);
  });

  it("validates decision log and finish gate", () => {
    expect(isAppDecisionLogComplete(APP_RESULT_TEMPLATE)).toBe(false);
    expect(isAppDecisionLogComplete(FILLED_DECISIONS)).toBe(true);
    expect(canProposeAppFinish("Spec-Monteur", 25, 5, APP_RESULT_TEMPLATE)).toBe(
      false
    );
    expect(canProposeAppFinish("Spec-Monteur", 25, 5, FILLED_DECISIONS)).toBe(
      true
    );
    expect(canProposeAppFinish("Produkt", 25, 5, FILLED_DECISIONS)).toBe(false);
    expect(
      canProposeAppFinish("Spec-Monteur", 25, 5, FILLED_DECISIONS, true)
    ).toBe(false);
  });

  it("enters revision phase after anchor turn", () => {
    expect(getAppCreativePhase(30, 5, 30)).toBe("revision");
    expect(getAppTurnType(30, 5, "UX", 30)).toBe("critique");
    expect(getAppTurnType(35, 5, "Spec-Monteur", 30)).toBe("assemble");
    expect(canUpdateAppArtifact("Spec-Monteur", 34, 5, 30)).toBe(false);
    expect(canUpdateAppArtifact("Spec-Monteur", 35, 5, 30)).toBe(true);
    expect(
      canProposeAppFinish("Spec-Monteur", 35, 5, FILLED_DECISIONS, false, 30)
    ).toBe(true);
    expect(
      canProposeAppFinish("Spec-Monteur", 32, 5, FILLED_DECISIONS, false, 30)
    ).toBe(false);
  });

  it("accepts decision markers with flexible spacing", () => {
    const spaced = FILLED_DECISIONS.replace(
      "Kernjob in ≤3 Schritten:",
      "Kernjob in ≤ 3 Schritten:"
    );
    expect(isAppDecisionLogComplete(spaced)).toBe(true);
  });
});
