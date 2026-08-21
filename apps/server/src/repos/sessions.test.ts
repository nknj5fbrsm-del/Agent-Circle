import { describe, it, expect, beforeEach } from "vitest";
import { openDb } from "../db";
import { createSession, getSession, listAgents } from "./sessions";

describe("sessions repo", () => {
  beforeEach(() => {
    openDb(":memory:");
  });

  it("creates session with agents and reloads", () => {
    const { session } = createSession({
      title: "Kampagne",
      goal: "Brainstorm Q3",
      topic: "brainstorm",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Moderator", role: "Moderator", focus: "leitet", avatarKey: "M" },
        { name: "Ideengeber", role: "Ideengeber", focus: "ideen", avatarKey: "I" },
      ],
    });
    const loaded = getSession(session.id);
    expect(loaded?.goal).toBe("Brainstorm Q3");
    expect(listAgents(session.id)).toHaveLength(2);
  });
});
