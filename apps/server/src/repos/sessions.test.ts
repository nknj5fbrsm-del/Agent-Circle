import { describe, it, expect, beforeEach } from "vitest";
import { createSession, getSession, listAgents } from "./sessions";
import { setupTestDb } from "../test/setup-db";

describe("sessions repo", () => {
  beforeEach(async () => {
    await setupTestDb();
  });

  it("creates session with agents and reloads", async () => {
    const { session } = await createSession({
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
    const loaded = await getSession(session.id);
    expect(loaded?.goal).toBe("Brainstorm Q3");
    expect(await listAgents(session.id)).toHaveLength(2);
  });

  it("seeds suno result template for songwriting teams", async () => {
    const { session } = await createSession({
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
    expect((await getSession(session.id))?.resultMarkdown).toContain("## Style Prompt");
    expect((await getSession(session.id))?.resultMarkdown).toContain("## Lyrics");
  });

  it("seeds app result template for software teams", async () => {
    const { session } = await createSession({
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
    expect((await getSession(session.id))?.resultMarkdown).toContain("## User Journey");
    expect((await getSession(session.id))?.resultMarkdown).toContain("## UX / Screens");
  });
});
