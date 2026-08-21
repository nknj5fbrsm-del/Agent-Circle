import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LlmProvider, ProviderResult } from "../providers/types";
import { openDb } from "../db";
import {
  createSession,
  getSession,
  listAgents,
  listMessages,
} from "../repos/sessions";
import { loadDefaultPricing } from "../cost/pricing";
import { OrchestratorEngine } from "./engine";

const usage: ProviderResult["usage"] = {
  inputTokens: 100,
  outputTokens: 50,
  cachedTokens: 0,
  thinkingTokens: 0,
  modelVersion: "mock",
};

function createTestSession(maxTurns = 40) {
  return createSession({
    title: "Launch",
    goal: "Plan the product launch",
    topic: "project",
    maxTurns,
    maxAgents: 8,
    agents: [
      {
        name: "Planner",
        role: "Product strategist",
        focus: "Create a practical launch sequence",
        avatarKey: "P",
      },
      {
        name: "Critic",
        role: "Risk reviewer",
        focus: "Find launch risks",
        avatarKey: "C",
      },
    ],
  });
}

describe("OrchestratorEngine", () => {
  beforeEach(() => {
    openDb(":memory:");
    loadDefaultPricing();
  });

  it("creates one message and turn while only the selected agent speaks", async () => {
    const { session, agents } = createTestSession();
    const statusesDuringComplete: string[][] = [];
    const provider: LlmProvider = {
      complete: vi.fn(async () => {
        statusesDuringComplete.push(
          listAgents(session.id).map((agent) => agent.status)
        );
        return { text: "Start with customer interviews.", usage };
      }),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);

    expect(listMessages(session.id)).toMatchObject([
      {
        fromAgentId: agents[0].id,
        body: "Start with customer interviews.",
      },
    ]);
    expect(getSession(session.id)?.turnCount).toBe(1);
    expect(statusesDuringComplete).toEqual([["speaking", "waiting"]]);
    expect(listAgents(session.id).map((agent) => agent.status)).toEqual([
      "waiting",
      "waiting",
    ]);
  });

  it("reaches maxTurns and makes no further provider calls", async () => {
    const { session } = createTestSession(1);
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "One turn only.", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    await engine.tick(session.id);

    expect(getSession(session.id)?.status).toBe("limit_reached");
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it("pauses on a fenced structured gate proposal", async () => {
    const { session } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: [
          "```json",
          JSON.stringify({
            gate: "spawn_agent",
            summary: "Add a researcher",
            payload: {
              name: "Researcher",
              role: "Research",
              focus: "Validate market assumptions",
            },
          }),
          "```",
        ].join("\n"),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    await engine.tick(session.id);

    const stored = getSession(session.id);
    expect(stored?.status).toBe("awaiting_approval");
    expect(stored?.pendingGate).toMatchObject({
      kind: "spawn_agent",
      summary: "Add a researcher",
    });
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it("approves a finish gate by marking the session done", async () => {
    const { session } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "finish",
          summary: "The launch plan is complete",
          payload: {},
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = getSession(session.id)?.pendingGate?.id;
    expect(gateId).toBeDefined();

    engine.approveGate(session.id, gateId!);

    expect(getSession(session.id)?.status).toBe("done");
    expect(getSession(session.id)?.pendingGate).toBeNull();
  });

  it("always passes the session goal and selected agent focus to the provider", async () => {
    const { session, agents } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "A focused response.", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);

    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionGoal: session.goal,
        agentFocus: agents[0].focus,
      })
    );
  });
});
