import { describe, expect, it } from "vitest";
import { buildSystemInstruction } from "./gemini";

describe("Gemini system instruction", () => {
  it("documents gate JSON and lists agent ids", () => {
    const instruction = buildSystemInstruction({
      sessionGoal: "Plan the launch",
      agentName: "Planner",
      agentRole: "Strategist",
      agentFocus: "Sequence work",
      topic: "project",
      agents: [
        {
          id: "agent-1",
          name: "Planner",
          role: "Strategist",
          focus: "Sequence work",
        },
      ],
      recentMessages: [],
    });

    expect(instruction).toContain('"gate"');
    expect(instruction).toContain("spawn_agent");
    expect(instruction).toContain("focus_change");
    expect(instruction).toContain("continue_limits");
    expect(instruction).toContain("agent-1");
    expect(instruction).toContain("Gate-Zusammenfassungen auf Deutsch");
  });
});
