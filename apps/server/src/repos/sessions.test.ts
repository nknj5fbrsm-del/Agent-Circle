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

  it("seeds suno result template for songwriting teams", () => {
    const { session } = createSession({
      title: "Neuer Song",
      goal: "Dark pop für Suno",
      topic: "brainstorm",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Lyrik", role: "Lyriker:in", focus: "Text", avatarKey: "L" },
        { name: "Suno Prompt", role: "Suno", focus: "Style", avatarKey: "S" },
      ],
    });
    expect(getSession(session.id)?.resultMarkdown).toContain("## Style Prompt");
    expect(getSession(session.id)?.resultMarkdown).toContain("## Lyrics");
  });

  it("seeds app result template for software teams", () => {
    const { session } = createSession({
      title: "Pendler App",
      goal: "Live-Abfahrten",
      topic: "project",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Produkt", role: "PO", focus: "Scope", avatarKey: "P" },
        { name: "Spec-Monteur", role: "Spec", focus: "Paket", avatarKey: "S" },
      ],
    });
    expect(getSession(session.id)?.resultMarkdown).toContain("## User Journey");
    expect(getSession(session.id)?.resultMarkdown).toContain("## UX / Screens");
  });
});
