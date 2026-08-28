import { describe, it, expect } from "vitest";
import { createMockProvider } from "./mock";

describe("mock provider", () => {
  it("returns text containing goal echo and filled usage", async () => {
    const provider = createMockProvider();
    const result = await provider.complete({
      sessionGoal: "Build a todo app",
      agentName: "Alice",
      agentRole: "Product Manager",
      agentFocus: "user stories",
      topic: "brainstorm",
      resultFormat: "default",
      turnCount: 0,
      agentCount: 0,
      currentResult: "",
      agents: [],
      recentMessages: [],
    });

    expect(result.text).toContain("Build a todo app");
    expect(result.usage.inputTokens).toBeGreaterThan(0);
    expect(result.usage.outputTokens).toBeGreaterThan(0);
    expect(result.usage.cachedTokens).toBe(0);
    expect(result.usage.thinkingTokens).toBe(0);
    expect(result.usage.modelVersion).toBe("mock");
  });
});
