import { describe, it, expect } from "vitest";
import type { Session, Agent, Message, GateKind } from "./types";

describe("shared types", () => {
  it("allows a minimal session shape", () => {
    const session: Session = {
      id: "s1",
      title: "Test",
      goal: "Ideen für X",
      topic: "brainstorm",
      status: "running",
      maxTurns: 40,
      maxAgents: 8,
      softCostUsd: 1,
      hardCostUsd: 5,
      turnCount: 0,
      createdAt: 0,
      updatedAt: 0,
      resultMarkdown: "",
      revisionBrief: null,
      revisionAnchorTurn: null,
    };
    expect(session.topic).toBe("brainstorm");
  });
});
