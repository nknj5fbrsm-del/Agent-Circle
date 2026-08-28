import { describe, expect, it } from "vitest";
import {
  evaluateStructuredFinish,
  extractFinishIntent,
} from "./finish-guard";

describe("finish-guard", () => {
  it("blocks finish from non-assembler and unapplied result bundle", () => {
    const base = {
      assemblerName: "Spec-Monteur",
      turnCount: 30,
      agentCount: 5,
      resultMarkdown: "ok",
      isDecisionLogComplete: () => true,
      listMissingMarkers: () => [] as string[],
      getPhase: () => "review",
    };

    expect(
      evaluateStructuredFinish({
        ...base,
        agentName: "Produkt",
        hasUnappliedResultBundle: false,
      }).reason
    ).toBe("wrong_agent");

    expect(
      evaluateStructuredFinish({
        ...base,
        agentName: "Spec-Monteur",
        hasUnappliedResultBundle: true,
      }).reason
    ).toBe("result_bundled");
  });

  it("allows finish when result was applied in the same turn", () => {
    expect(
      evaluateStructuredFinish({
        agentName: "Spec-Monteur",
        assemblerName: "Spec-Monteur",
        turnCount: 30,
        agentCount: 5,
        resultMarkdown: "complete",
        hasUnappliedResultBundle: false,
        isDecisionLogComplete: () => true,
        listMissingMarkers: () => [],
        getPhase: () => "review",
      }).allowed
    ).toBe(true);
  });

  it("lists missing decision markers in detail", () => {
    const result = evaluateStructuredFinish({
      agentName: "Spec-Monteur",
      assemblerName: "Spec-Monteur",
      turnCount: 30,
      agentCount: 5,
      resultMarkdown: "incomplete",
      hasUnappliedResultBundle: false,
      isDecisionLogComplete: () => false,
      listMissingMarkers: () => ["Nutzerproblem", "UI-Prinzip"],
      getPhase: () => "review",
    });
    expect(result.reason).toBe("decisions_incomplete");
    expect(result.detail).toContain("Nutzerproblem");
    expect(result.detail).toContain("UI-Prinzip");
  });

  it("allows finish in revision after critique round", () => {
    expect(
      evaluateStructuredFinish({
        agentName: "Spec-Monteur",
        assemblerName: "Spec-Monteur",
        turnCount: 32,
        agentCount: 5,
        resultMarkdown: "complete",
        hasUnappliedResultBundle: false,
        isDecisionLogComplete: () => true,
        listMissingMarkers: () => [],
        getPhase: () => "revision",
        revisionAnchorTurn: 30,
      }).reason
    ).toBe("too_early");

    expect(
      evaluateStructuredFinish({
        agentName: "Spec-Monteur",
        assemblerName: "Spec-Monteur",
        turnCount: 35,
        agentCount: 5,
        resultMarkdown: "complete",
        hasUnappliedResultBundle: false,
        isDecisionLogComplete: () => true,
        listMissingMarkers: () => [],
        getPhase: () => "revision",
        revisionAnchorTurn: 30,
      }).allowed
    ).toBe(true);
  });

  it("extracts finish intent when full JSON is broken by result", () => {
    const broken = `{
  "gate": "finish",
  "summary": "Paket fertig",
  "payload": {},
  "message": "Abschluss durch Spec-Monteur",
  "result": "# Spec
## broken
}`;
    const recovered = extractFinishIntent(broken);
    expect(recovered).toMatchObject({
      gate: "finish",
      summary: "Paket fertig",
      message: "Abschluss durch Spec-Monteur",
    });
  });
});
