import { describe, it, expect, beforeEach } from "vitest";
import { createSession } from "../repos/sessions";
import { setupTestDb } from "../test/setup-db";
import { recordCost, sumSessionCost } from "./ledger";

const minimalSession = {
  title: "Test",
  goal: "Goal",
  topic: "brainstorm" as const,
  maxTurns: 10,
  maxAgents: 4,
  agents: [
    { name: "A", role: "Role", focus: "focus", avatarKey: "A" },
  ],
};

describe("ledger", () => {
  beforeEach(async () => {
    await setupTestDb();
  });

  it("aggregates known costs", async () => {
    const { session } = await createSession(minimalSession);
    await recordCost({
      sessionId: session.id,
      turnIndex: 0,
      usage: {
        inputTokens: 1_000_000,
        outputTokens: 0,
        cachedTokens: 0,
        thinkingTokens: 0,
        modelVersion: "gemini-2.5-flash",
      },
    });
    const sum = await sumSessionCost(session.id);
    expect(sum.usd).toBeCloseTo(0.3, 5);
    expect(sum.unknown).toBe(false);
    expect(sum.tokens).toEqual({
      input: 1_000_000,
      output: 0,
      cached: 0,
      thinking: 0,
    });
  });

  it("sets unknown when model not priced", async () => {
    const { session } = await createSession(minimalSession);
    await recordCost({
      sessionId: session.id,
      turnIndex: 0,
      usage: {
        inputTokens: 100,
        outputTokens: 100,
        cachedTokens: 0,
        thinkingTokens: 0,
        modelVersion: "totally-unknown-model",
      },
    });
    const sum = await sumSessionCost(session.id);
    expect(sum.usd).toBe(0);
    expect(sum.unknown).toBe(true);
  });

  it("aggregates multiple entries", async () => {
    const { session } = await createSession(minimalSession);
    const usage = {
      inputTokens: 500_000,
      outputTokens: 0,
      cachedTokens: 0,
      thinkingTokens: 0,
      modelVersion: "gemini-2.5-flash",
    };
    await recordCost({ sessionId: session.id, turnIndex: 0, usage });
    await recordCost({ sessionId: session.id, turnIndex: 1, usage });
    const sum = await sumSessionCost(session.id);
    expect(sum.usd).toBeCloseTo(0.3, 5);
    expect(sum.unknown).toBe(false);
  });
});
