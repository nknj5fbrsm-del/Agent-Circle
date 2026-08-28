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
      resultMarkdown: "",
      revisionBrief: null,
      revisionAnchorTurn: null,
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

    expect(context.currentResult).toBe("");
    expect(context.resultFormat).toBe("default");
    expect(context.turnCount).toBe(0);
    expect(context.agentCount).toBe(1);
    expect(context.agents).toEqual([
      {
        id: "agent-1",
        name: "Planner",
        role: "Strategist",
        focus: "Sequence work",
      },
    ]);
  });

  it("uses suno result format when Suno Prompt agent is present", () => {
    const session = {
      id: "session-1",
      title: "Song",
      goal: "Dark pop track for Suno",
      topic: "brainstorm",
      status: "running",
      maxTurns: 40,
      maxAgents: 8,
      softCostUsd: 1,
      hardCostUsd: 5,
      turnCount: 0,
      pendingGate: null,
      createdAt: 1,
      updatedAt: 1,
      resultMarkdown: "# Suno Prompt",
      revisionBrief: null,
      revisionAnchorTurn: null,
    } satisfies Session;
    const agents = [
      {
        id: "agent-1",
        sessionId: session.id,
        name: "Suno Prompt",
        role: "Suno-Prompt-Engineer",
        focus: "Style-Prompt",
        avatarKey: "S",
        status: "waiting",
        sortOrder: 0,
      },
    ] satisfies Agent[];

    const context = buildContext(session, agents[0], agents, []);
    expect(context.resultFormat).toBe("suno");
    expect(context.creativePhase).toBe("briefing");
  });

  it("uses app result format when Spec-Monteur is present", () => {
    const session = {
      id: "session-2",
      title: "App",
      goal: "Pendler-App",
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
      resultMarkdown: "# App",
      revisionBrief: null,
      revisionAnchorTurn: null,
    } satisfies Session;
    const agents = [
      {
        id: "agent-1",
        sessionId: session.id,
        name: "Spec-Monteur",
        role: "Spezifikation",
        focus: "Spec",
        avatarKey: "S",
        status: "waiting",
        sortOrder: 0,
      },
    ] satisfies Agent[];

    expect(buildContext(session, agents[0], agents, []).resultFormat).toBe("app");
  });
});
