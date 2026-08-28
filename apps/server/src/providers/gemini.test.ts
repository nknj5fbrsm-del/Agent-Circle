import { describe, expect, it } from "vitest";
import { buildContents, buildSystemInstruction } from "./gemini";

const baseCtx = {
  sessionGoal: "Plan the launch",
  agentName: "Planner",
  agentRole: "Strategist",
  agentFocus: "Sequence work",
  topic: "project" as const,
  resultFormat: "default" as const,
  turnCount: 0,
  agentCount: 1,
  currentResult: "",
  agents: [
    {
      id: "agent-1",
      name: "Planner",
      role: "Strategist",
      focus: "Sequence work",
    },
  ],
  recentMessages: [] as { from: string; body: string; type: string }[],
};

describe("Gemini system instruction", () => {
  it("documents gate JSON and lists agent ids", () => {
    const instruction = buildSystemInstruction(baseCtx);

    expect(instruction).toContain('"gate"');
    expect(instruction).toContain("spawn_agent");
    expect(instruction).toContain("focus_change");
    expect(instruction).toContain("continue_limits");
    expect(instruction).toContain("ask_user");
    expect(instruction).toContain("NUTZER IM TEAM");
    expect(instruction).toContain("agent-1");
    expect(instruction).toContain("Gate-Zusammenfassungen auf Deutsch");
    expect(instruction).toContain('"result"');
    expect(instruction).toContain("gemeinsames Ergebnis-Dokument");
  });

  it("includes suno instructions for songwriting sessions", () => {
    const instruction = buildSystemInstruction({
      ...baseCtx,
      agentName: "Produzent:in",
      resultFormat: "suno",
      creativeTurnType: "critique",
      creativePhase: "jam",
      sunoTurnType: "critique",
      sunoCreativePhase: "jam",
      turnCount: 6,
      agentCount: 5,
    });

    expect(instruction).toContain("Style Prompt");
    expect(instruction).toContain("Zug-Typ: critique");
    expect(instruction).toContain("Rollen-Hinweis:");
    expect(instruction).toContain("FORMAT-HYBRID");
    expect(instruction).toContain("220–280");
  });

  it("includes app instructions for software sessions", () => {
    const instruction = buildSystemInstruction({
      ...baseCtx,
      agentName: "Nutzer:in",
      resultFormat: "app",
      creativeTurnType: "critique",
      creativePhase: "jam",
      turnCount: 6,
      agentCount: 5,
    });

    expect(instruction).toContain("User Journey");
    expect(instruction).toContain("First Success");
    expect(instruction).toContain("Rollen-Hinweis:");
  });
});

describe("Gemini contents", () => {
  it("always ends with a user turn when history ends on the current agent", () => {
    const contents = buildContents({
      ...baseCtx,
      recentMessages: [
        { from: "Critic", body: "Risiko prüfen.", type: "critique" },
        { from: "Planner", body: "Meilenstein 1.", type: "idea" },
      ],
    });

    expect(contents.at(-1)?.role).toBe("user");
    expect(contents.some((item) => item.role === "model")).toBe(true);
  });

  it("uses a user prompt when there is no history", () => {
    const contents = buildContents(baseCtx);
    expect(contents).toEqual([
      {
        role: "user",
        parts: [{ text: "Beginne deinen Beitrag zur Session." }],
      },
    ]);
  });
});
