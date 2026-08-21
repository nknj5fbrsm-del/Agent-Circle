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

function createTestSession(
  maxTurns = 40,
  maxAgents = 8,
  costs: { softCostUsd?: number; hardCostUsd?: number } = {}
) {
  return createSession({
    title: "Launch",
    goal: "Plan the product launch",
    topic: "project",
    maxTurns,
    maxAgents,
    softCostUsd: costs.softCostUsd,
    hardCostUsd: costs.hardCostUsd,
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
    expect(() => engine.startSession(session.id)).toThrow(/pending gate/i);
    expect(() => engine.resume(session.id)).toThrow(/pending gate/i);
    await engine.tick(session.id);

    const stored = getSession(session.id);
    expect(stored?.status).toBe("awaiting_approval");
    expect(stored?.pendingGate).toMatchObject({
      kind: "spawn_agent",
      summary: "Add a researcher",
    });
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it("preserves awaiting_approval when pausing during a pending gate", async () => {
    const { session } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "spawn_agent",
          summary: "Add a researcher",
          payload: {
            name: "Researcher",
            role: "Research",
            focus: "Validate market assumptions",
          },
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);

    const gateBefore = getSession(session.id)?.pendingGate;
    expect(gateBefore).toBeDefined();

    const paused = engine.pause(session.id);
    expect(paused.status).toBe("awaiting_approval");
    expect(getSession(session.id)).toMatchObject({
      status: "awaiting_approval",
      pendingGate: gateBefore,
    });

    expect(() => engine.resume(session.id)).toThrow(/pending gate/i);
    expect(getSession(session.id)).toMatchObject({
      status: "awaiting_approval",
      pendingGate: gateBefore,
    });
  });

  it("auto-rejects a spawn gate when maxAgents is reached", async () => {
    const { session } = createTestSession(40, 2);
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "spawn_agent",
          summary: "Add a researcher",
          payload: {
            name: "Researcher",
            role: "Research",
            focus: "Validate assumptions",
          },
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = getSession(session.id)?.pendingGate?.id;

    expect(() => engine.approveGate(session.id, gateId!)).not.toThrow();
    expect(getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
    });
    expect(listAgents(session.id)).toHaveLength(2);
  });

  it("approves continue_limits by extending the turn limit", async () => {
    const { session } = createTestSession(1);
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "First turn.", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = getSession(session.id)?.pendingGate?.id;
    engine.approveGate(session.id, gateId!);

    expect(getSession(session.id)).toMatchObject({
      status: "running",
      maxTurns: 101,
      pendingGate: null,
    });
  });

  it("rejects a gate and resumes the session", async () => {
    const { session } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "finish",
          summary: "Finish now",
          payload: {},
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = getSession(session.id)?.pendingGate?.id;
    engine.rejectGate(session.id, gateId!);

    expect(getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
    });
  });

  it("approves focus_change with an agentId", async () => {
    const { session, agents } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "focus_change",
          summary: "Sharpen the critic",
          payload: {
            agentId: agents[1].id,
            focus: "Review launch dependencies",
          },
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = getSession(session.id)?.pendingGate?.id;
    engine.approveGate(session.id, gateId!);

    expect(listAgents(session.id)[1].focus).toBe("Review launch dependencies");
    expect(getSession(session.id)?.pendingGate).toBeNull();
  });

  it("stores invalid gate payloads as normal messages", async () => {
    const { session } = createTestSession();
    const text = JSON.stringify({
      gate: "focus_change",
      summary: "Missing agent",
      payload: { focus: "New focus" },
    });
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text, usage })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);

    expect(getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
    });
    expect(listMessages(session.id)[0].body).toBe(text);
  });

  it("pauses the session and marks the agent errored on provider failure", async () => {
    const { session, agents } = createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => {
        throw new Error("provider unavailable");
      }),
    };
    const engine = new OrchestratorEngine(provider);
    const events: unknown[] = [];
    engine.events.on("event", (event) => events.push(event));

    engine.startSession(session.id);
    await expect(engine.tick(session.id)).rejects.toThrow("provider unavailable");

    expect(getSession(session.id)?.status).toBe("paused");
    expect(listAgents(session.id)[0]).toMatchObject({
      id: agents[0].id,
      status: "error",
    });
    expect(events).toContainEqual({ type: "error", payload: "provider unavailable" });
  });

  it("opens a cost approval gate after reaching the hard limit", async () => {
    const { session } = createTestSession(40, 8, {
      softCostUsd: 0.1,
      hardCostUsd: 0.2,
    });
    const paidUsage = {
      ...usage,
      inputTokens: 1_000_000,
      modelVersion: "gemini-2.5-flash",
    };
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "Kostenpflichtige Antwort.", usage: paidUsage })),
    };
    const engine = new OrchestratorEngine(provider);

    engine.startSession(session.id);
    await engine.tick(session.id);

    expect(getSession(session.id)).toMatchObject({
      status: "limit_reached",
      pendingGate: {
        kind: "continue_cost",
        summary: expect.stringContaining("Kostenlimit"),
      },
    });
    expect(provider.complete).toHaveBeenCalledTimes(1);

    const gateId = getSession(session.id)?.pendingGate?.id;
    engine.approveGate(session.id, gateId!);
    expect(getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
      hardCostUsd: 5.2,
    });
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
