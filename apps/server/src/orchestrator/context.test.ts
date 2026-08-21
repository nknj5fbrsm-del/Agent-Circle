import { describe, expect, it } from "vitest";
import type { Agent, Session } from "@agent-circle/shared";
import { buildContext } from "./context";

describe("buildContext", () => {
  it("includes agent ids so focus_change gates can target an agent", () => {
    const session = {
      id: "session-1",
      title: "Launch",
      goal: "Plan the launch",
      topic: "project",
      status: "running",
      maxTurns: 40,
      maxAgents: 8,
      softCostUsd: 1,
      hardCostUsd: 5,
      turnCount: 0,
      pendingGate: null,
      createdAt: 1,
      updatedAt: 1,
    } satisfies Session;
    const agents = [
      {
        id: "agent-1",
        sessionId: session.id,
        name: "Planner",
        role: "Strategist",
        focus: "Sequence work",
        avatarKey: "P",
        status: "waiting",
        sortOrder: 0,
      },
    ] satisfies Agent[];

    const context = buildContext(session, agents[0], agents, []);

    expect(context.agents).toEqual([
      {
        id: "agent-1",
        name: "Planner",
        role: "Strategist",
        focus: "Sequence work",
      },
    ]);
  });
});
