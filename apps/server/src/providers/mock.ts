import type { AgentCompleteContext, LlmProvider, ProviderResult } from "./types";

export function createMockProvider(): LlmProvider {
  return {
    async complete(ctx: AgentCompleteContext): Promise<ProviderResult> {
      return {
        text: `[mock] Responding to goal: ${ctx.sessionGoal}`,
        usage: {
          inputTokens: 100,
          outputTokens: 50,
          cachedTokens: 0,
          thinkingTokens: 0,
          modelVersion: "mock",
        },
      };
    },
  };
}
