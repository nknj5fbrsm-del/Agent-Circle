import { describe, it, expect, beforeEach } from "vitest";
import { openDb } from "../db";
import { createSession } from "../repos/sessions";
import { loadDefaultPricing } from "./pricing";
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
  beforeEach(() => {
    openDb(":memory:");
    loadDefaultPricing();
  });

  it("aggregates known costs", () => {
    const { session } = createSession(minimalSession);
    recordCost({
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
    const sum = sumSessionCost(session.id);
    expect(sum.usd).toBeCloseTo(0.3, 5);
    expect(sum.unknown).toBe(false);
    expect(sum.tokens).toEqual({
      input: 1_000_000,
      output: 0,
      cached: 0,
      thinking: 0,
    });
  });

  it("sets unknown when model not priced", () => {
    const { session } = createSession(minimalSession);
    recordCost({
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
    const sum = sumSessionCost(session.id);
    expect(sum.usd).toBe(0);
    expect(sum.unknown).toBe(true);
  });

  it("aggregates multiple entries", () => {
    const { session } = createSession(minimalSession);
    const usage = {
      inputTokens: 500_000,
      outputTokens: 0,
      cachedTokens: 0,
      thinkingTokens: 0,
      modelVersion: "gemini-2.5-flash",
    };
    recordCost({ sessionId: session.id, turnIndex: 0, usage });
    recordCost({ sessionId: session.id, turnIndex: 1, usage });
    const sum = sumSessionCost(session.id);
    expect(sum.usd).toBeCloseTo(0.3, 5);
    expect(sum.unknown).toBe(false);
  });
});
