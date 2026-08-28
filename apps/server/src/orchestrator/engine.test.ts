import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LlmProvider, ProviderResult } from "../providers/types";
import { setupTestDb } from "../test/setup-db";
import {
  createSession,
  getSession,
  listAgents,
  listMessages,
} from "../repos/sessions";
import { OrchestratorEngine } from "./engine";

const usage: ProviderResult["usage"] = {
  inputTokens: 100,
  outputTokens: 50,
  cachedTokens: 0,
  thinkingTokens: 0,
  modelVersion: "mock",
};

async function createTestSession(
  maxTurns = 40,
  maxAgents = 8,
  costs: { softCostUsd?: number; hardCostUsd?: number } = {}
) {
  return await createSession({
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
  beforeEach(async () => {
    await setupTestDb();
  });

  it("creates one message and turn while only the selected agent speaks", async () => {
    const { session, agents } = await createTestSession();
    const statusesDuringComplete: string[][] = [];
    const provider: LlmProvider = {
      complete: vi.fn(async () => {
        statusesDuringComplete.push(
          (await listAgents(session.id)).map((agent) => agent.status)
        );
        return { text: "Start with customer interviews.", usage };
      }),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect(await listMessages(session.id)).toMatchObject([
      {
        fromAgentId: agents[0].id,
        body: "Start with customer interviews.",
      },
    ]);
    expect((await getSession(session.id))?.turnCount).toBe(1);
    expect(statusesDuringComplete).toEqual([["speaking", "waiting"]]);
    expect((await listAgents(session.id)).map((agent) => agent.status)).toEqual([
      "waiting",
      "waiting",
    ]);
  });

  it("reaches maxTurns and makes no further provider calls", async () => {
    const { session } = await createTestSession(1);
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "One turn only.", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);
    await engine.tick(session.id);

    expect((await getSession(session.id))?.status).toBe("limit_reached");
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it("pauses on a fenced structured gate proposal", async () => {
    const { session } = await createTestSession();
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

    await engine.startSession(session.id);
    await engine.tick(session.id);
    await expect(engine.startSession(session.id)).rejects.toThrow(/pending gate/i);
    await expect(engine.resume(session.id)).rejects.toThrow(/pending gate/i);
    await engine.tick(session.id);

    const stored = await getSession(session.id);
    expect(stored?.status).toBe("awaiting_approval");
    expect(stored?.pendingGate).toMatchObject({
      kind: "spawn_agent",
      summary: "Add a researcher",
    });
    expect(provider.complete).toHaveBeenCalledTimes(1);
  });

  it("preserves awaiting_approval when pausing during a pending gate", async () => {
    const { session } = await createTestSession();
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

    await engine.startSession(session.id);
    await engine.tick(session.id);

    const gateBefore = (await getSession(session.id))?.pendingGate;
    expect(gateBefore).toBeDefined();

    const paused = await engine.pause(session.id);
    expect(paused.status).toBe("awaiting_approval");
    expect(await getSession(session.id)).toMatchObject({
      status: "awaiting_approval",
      pendingGate: gateBefore,
    });

    await expect(engine.resume(session.id)).rejects.toThrow(/pending gate/i);
    expect(await getSession(session.id)).toMatchObject({
      status: "awaiting_approval",
      pendingGate: gateBefore,
    });
  });

  it("auto-rejects a spawn gate when maxAgents is reached", async () => {
    const { session } = await createTestSession(40, 2);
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

    await engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = (await getSession(session.id))?.pendingGate?.id;

    await expect(engine.approveGate(session.id, gateId!)).resolves.toBeDefined();
    expect(await getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
    });
    expect(await listAgents(session.id)).toHaveLength(2);
  });

  it("approves continue_limits by extending the turn limit", async () => {
    const { session } = await createTestSession(1);
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "First turn.", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = (await getSession(session.id))?.pendingGate?.id;
    await engine.approveGate(session.id, gateId!);

    expect(await getSession(session.id)).toMatchObject({
      status: "running",
      maxTurns: 41,
      pendingGate: null,
    });
  });

  it("rejects a gate and resumes the session", async () => {
    const { session } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "finish",
          summary: "Done?",
          payload: {},
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = (await getSession(session.id))?.pendingGate?.id;
    await engine.rejectGate(session.id, gateId!);

    expect((await getSession(session.id))?.status).toBe("running");
    expect((await getSession(session.id))?.pendingGate).toBeNull();
  });

  it("records user answers for ask_user gates", async () => {
    const { session, agents } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "ask_user",
          summary: "Zielgruppe klären",
          payload: { question: "Wer ist die Zielgruppe?" },
          message: "Ich brauche Input vom Nutzer.",
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    const gate = (await getSession(session.id))?.pendingGate;
    expect(gate?.kind).toBe("ask_user");
    expect(gate?.payload.fromAgentId).toBe(agents[0].id);

    await engine.approveGate(session.id, gate!.id, {
      answer: "Berufspendler 25–45",
    });

    expect((await getSession(session.id))?.status).toBe("running");
    expect((await listMessages(session.id)).at(-1)).toMatchObject({
      type: "user",
      body: "Berufspendler 25–45",
      toAgentId: agents[0].id,
    });
  });

  it("skips ask_user gates when the user rejects", async () => {
    const { session } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "ask_user",
          summary: "Budget?",
          payload: { question: "Wie hoch ist das Budget?" },
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = (await getSession(session.id))?.pendingGate?.id;
    await engine.rejectGate(session.id, gateId!);

    expect((await getSession(session.id))?.status).toBe("running");
    expect((await listMessages(session.id)).at(-1)?.body).toContain("übersprungen");
  });

  it("approves focus_change with an agentId", async () => {
    const { session, agents } = await createTestSession();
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

    await engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = (await getSession(session.id))?.pendingGate?.id;
    await engine.approveGate(session.id, gateId!);

    expect((await listAgents(session.id))[1].focus).toBe("Review launch dependencies");
    expect((await getSession(session.id))?.pendingGate).toBeNull();
  });

  it("stores invalid gate payloads as normal messages", async () => {
    const { session } = await createTestSession();
    const text = JSON.stringify({
      gate: "focus_change",
      summary: "Missing agent",
      payload: { focus: "New focus" },
    });
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text, usage })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect(await getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
    });
    expect((await listMessages(session.id))[0].body).toBe(text);
  });

  it("pauses the session and marks the agent errored on provider failure", async () => {
    const { session, agents } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => {
        throw new Error("provider unavailable");
      }),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await expect(engine.tick(session.id)).rejects.toThrow("provider unavailable");

    expect((await getSession(session.id))?.status).toBe("paused");
    expect((await listAgents(session.id))[0]).toMatchObject({
      id: agents[0].id,
      status: "error",
    });
  });

  it("opens a cost approval gate after reaching the hard limit", async () => {
    const { session } = await createTestSession(40, 8, {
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

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect(await getSession(session.id)).toMatchObject({
      status: "limit_reached",
      pendingGate: {
        kind: "continue_cost",
        summary: expect.stringContaining("Kostenlimit"),
      },
    });
    expect(provider.complete).toHaveBeenCalledTimes(1);

    const gateId = (await getSession(session.id))?.pendingGate?.id;
    await engine.approveGate(session.id, gateId!);
    expect(await getSession(session.id)).toMatchObject({
      status: "running",
      pendingGate: null,
      hardCostUsd: 5.2,
    });
  });

  it("approves a finish gate by marking the session done", async () => {
    const { session } = await createTestSession();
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

    await engine.startSession(session.id);
    await engine.tick(session.id);
    const gateId = (await getSession(session.id))?.pendingGate?.id;
    expect(gateId).toBeDefined();

    await engine.approveGate(session.id, gateId!);

    expect((await getSession(session.id))?.status).toBe("done");
    expect((await getSession(session.id))?.pendingGate).toBeNull();
    expect((await listMessages(session.id))[0].body).toBe("The launch plan is complete");
  });

  it("blocks early suno result updates and finish gates", async () => {
    const { session } = await createSession({
      title: "Song",
      goal: "R&B Track",
      topic: "brainstorm",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Lyrik", role: "Lyriker:in", focus: "Text", avatarKey: "L" },
        { name: "Regie", role: "Regie", focus: "Struktur", avatarKey: "R" },
        { name: "Melodie", role: "Komposition", focus: "Form", avatarKey: "M" },
        {
          name: "Produzent:in",
          role: "Qualität",
          focus: "Kritik",
          avatarKey: "P",
        },
        {
          name: "Suno Prompt",
          role: "Suno-Monteur",
          focus: "Style",
          avatarKey: "S",
        },
      ],
    });
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "finish",
          summary: "Zu früh fertig",
          payload: {},
          result: "## Style Prompt\nDone",
          message: "Mein Band-Beitrag",
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect((await getSession(session.id))?.resultMarkdown).toContain("## Entscheidungen");
    expect((await getSession(session.id))?.resultMarkdown).not.toContain("Done");
    expect((await getSession(session.id))?.pendingGate).toBeNull();
    expect((await listMessages(session.id))[0].body).toContain("Mein Band-Beitrag");
    expect((await listMessages(session.id))[0].body).toContain("⚠️");
  });

  it("blocks early app result updates and finish gates", async () => {
    const { session } = await createSession({
      title: "App",
      goal: "Pendler App",
      topic: "project",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Produkt", role: "PO", focus: "Scope", avatarKey: "P" },
        { name: "Nutzer:in", role: "User", focus: "Klarheit", avatarKey: "N" },
        { name: "UX", role: "UX", focus: "UI", avatarKey: "U" },
        { name: "Technik", role: "Arch", focus: "Stack", avatarKey: "T" },
        {
          name: "Spec-Monteur",
          role: "Spec",
          focus: "Paket",
          avatarKey: "S",
        },
      ],
    });
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "finish",
          summary: "Zu früh",
          payload: {},
          result: "## Produkt-Spec\nDone",
          message: "Mein Beitrag",
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect((await getSession(session.id))?.resultMarkdown).toContain("## User Journey");
    expect((await getSession(session.id))?.resultMarkdown).not.toContain("Done");
    expect((await getSession(session.id))?.pendingGate).toBeNull();
    expect((await listMessages(session.id))[0].body).toContain("Mein Beitrag");
    expect((await listMessages(session.id))[0].body).toContain("⚠️");
  });

  it("rejects finish from non-assembler with timeline warning", async () => {
    const { session } = await createSession({
      title: "App",
      goal: "Pendler App",
      topic: "project",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Produkt", role: "PO", focus: "Scope", avatarKey: "P" },
        { name: "Nutzer:in", role: "User", focus: "Klarheit", avatarKey: "N" },
        { name: "UX", role: "UX", focus: "UI", avatarKey: "U" },
        { name: "Technik", role: "Arch", focus: "Stack", avatarKey: "T" },
        {
          name: "Spec-Monteur",
          role: "Spec",
          focus: "Paket",
          avatarKey: "S",
        },
      ],
    });
    // Advance turnCount into review by ticking with plain text first... 
    // Simpler: mock provider and manually we need turnCount high.
    // Use many plain ticks then finish from Produkt.
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          gate: "finish",
          summary: "Ich schließe ab",
          payload: {},
          message: "Freigabe von Produkt",
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);
    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect((await getSession(session.id))?.pendingGate).toBeNull();
    expect((await listMessages(session.id))[0].body).toContain("Nur Spec-Monteur");
  });

  it("always passes the session goal and selected agent focus to the provider", async () => {
    const { session, agents } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "A focused response.", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionGoal: session.goal,
        agentFocus: agents[0].focus,
      })
    );
  });

  it("stores a living result document from JSON and keeps a timeline note", async () => {
    const { session } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({
        text: JSON.stringify({
          result: "# Kapitel 1\n\nDie Bühne ist dunkel.",
          message: "Erstes Kapitel angelegt.",
        }),
        usage,
      })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);

    expect((await getSession(session.id))?.resultMarkdown).toBe(
      "# Kapitel 1\n\nDie Bühne ist dunkel."
    );
    expect((await listMessages(session.id))[0].body).toBe("Erstes Kapitel angelegt.");
    expect(provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({ currentResult: "" })
    );
  });

  it("keeps a previous result when a later turn has no result JSON", async () => {
    const { session } = await createTestSession();
    const provider: LlmProvider = {
      complete: vi
        .fn()
        .mockResolvedValueOnce({
          text: JSON.stringify({ result: "Stand A", message: "A" }),
          usage,
        })
        .mockResolvedValueOnce({
          text: "Nur Diskussion.",
          usage,
        }),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);
    await engine.tick(session.id);

    expect((await getSession(session.id))?.resultMarkdown).toBe("Stand A");
    expect((await listMessages(session.id))[1].body).toBe("Nur Diskussion.");
    expect(provider.complete).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentResult: "Stand A" })
    );
  });

  it("starts a same-session revision with brief and extra turns", async () => {
    const { session } = await createTestSession(5);
    const provider: LlmProvider = {
      complete: vi.fn(async () => ({ text: "ok", usage })),
    };
    const engine = new OrchestratorEngine(provider);

    await engine.startSession(session.id);
    await engine.tick(session.id);
    await engine.stop(session.id);

    const revised = await engine.revise(session.id, {
      brief: "Dark Mode ergänzen",
      extraTurns: 15,
    });

    expect(revised.status).toBe("running");
    expect(revised.maxTurns).toBe(20);
    expect(revised.revisionBrief).toBe("Dark Mode ergänzen");
    expect(revised.revisionAnchorTurn).toBe(1);
    expect((await listMessages(session.id)).at(-1)).toMatchObject({
      type: "system",
      body: expect.stringContaining("Dark Mode ergänzen"),
    });
  });
});
