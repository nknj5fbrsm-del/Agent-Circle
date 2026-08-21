import type { Agent, Session, SessionEvent, Topic } from "@agent-circle/shared";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { OrchestratorEngine, DEFAULT_MAX_AGENTS, DEFAULT_MAX_TURNS } from "../orchestrator/engine";
import { getTemplate, listTemplates, suggestTeam } from "../orchestrator/templates";
import { createGeminiProvider } from "../providers/gemini";
import { createMockProvider } from "../providers/mock";
import type { LlmProvider } from "../providers/types";
import { sumSessionCost } from "../cost/ledger";
import {
  createSession,
  getSession,
  listAgents,
  listMessages,
} from "../repos/sessions";

interface CreateSessionBody {
  title?: unknown;
  goal?: unknown;
  topic?: unknown;
  templateId?: unknown;
  agents?: unknown;
  maxTurns?: unknown;
  maxAgents?: unknown;
  softCostUsd?: unknown;
  hardCostUsd?: unknown;
}

interface AgentInput {
  name: string;
  role: string;
  focus: string;
  avatarKey: string;
}

class ApiError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

function providerFromEnv(): LlmProvider {
  const provider = process.env.LLM_PROVIDER ?? "mock";
  if (provider === "mock") {
    return createMockProvider();
  }
  if (provider === "gemini") {
    return createGeminiProvider();
  }
  throw new Error(`Unsupported LLM_PROVIDER: ${provider}`);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApiError(400, `${field} must be a non-empty string`);
  }
  return value.trim();
}

function positiveInteger(
  value: unknown,
  field: string,
  fallback: number
): number {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new ApiError(400, `${field} must be a positive integer`);
  }
  return value;
}

function positiveNumber(value: unknown, field: string, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ApiError(400, `${field} must be a positive number`);
  }
  return value;
}

function envCostDefault(name: "SOFT_COST_USD" | "HARD_COST_USD", fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function parseAgents(value: unknown): AgentInput[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new ApiError(400, "agents must be a non-empty array");
  }
  return value.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new ApiError(400, `agents[${index}] must be an object`);
    }
    const agent = item as Record<string, unknown>;
    const name = requiredText(agent.name, `agents[${index}].name`);
    return {
      name,
      role: requiredText(agent.role, `agents[${index}].role`),
      focus: requiredText(agent.focus, `agents[${index}].focus`),
      avatarKey:
        typeof agent.avatarKey === "string" && agent.avatarKey.trim()
          ? agent.avatarKey.trim()
          : name.slice(0, 1).toUpperCase(),
    };
  });
}

function parseCreateBody(body: CreateSessionBody) {
  const title = requiredText(body.title, "title");
  const goal = requiredText(body.goal, "goal");
  if (body.topic !== "project" && body.topic !== "brainstorm") {
    throw new ApiError(400, "topic must be project or brainstorm");
  }
  const topic: Topic = body.topic;
  let agents = parseAgents(body.agents);
  if (!agents) {
    if (body.templateId !== undefined && typeof body.templateId !== "string") {
      throw new ApiError(400, "templateId must be a string");
    }
    try {
      agents = body.templateId
        ? getTemplate(body.templateId as Parameters<typeof getTemplate>[0]).agents
        : suggestTeam(goal, topic).agents;
    } catch (error) {
      throw new ApiError(
        400,
        error instanceof Error ? error.message : "Invalid template"
      );
    }
  }
  const maxTurns = positiveInteger(body.maxTurns, "maxTurns", DEFAULT_MAX_TURNS);
  const maxAgents = positiveInteger(body.maxAgents, "maxAgents", DEFAULT_MAX_AGENTS);
  const softCostUsd = positiveNumber(
    body.softCostUsd,
    "softCostUsd",
    envCostDefault("SOFT_COST_USD", 1)
  );
  const hardCostUsd = positiveNumber(
    body.hardCostUsd,
    "hardCostUsd",
    envCostDefault("HARD_COST_USD", 5)
  );
  if (agents.length > maxAgents) {
    throw new ApiError(400, "maxAgents cannot be smaller than the initial team");
  }
  if (softCostUsd >= hardCostUsd) {
    throw new ApiError(400, "softCostUsd must be smaller than hardCostUsd");
  }
  return {
    title,
    goal,
    topic,
    agents,
    maxTurns,
    maxAgents,
    softCostUsd,
    hardCostUsd,
  };
}

function sessionPayload(session: Session): { session: Session; agents: Agent[] } {
  return { session, agents: listAgents(session.id) };
}

export function createSessionApp(options?: {
  providerFactory?: () => LlmProvider;
}): Hono {
  const app = new Hono();
  const engines = new Map<string, OrchestratorEngine>();
  const loops = new Map<string, Promise<void>>();
  const createProvider = options?.providerFactory ?? providerFromEnv;

  const requireSession = (id: string): Session => {
    const session = getSession(id);
    if (!session) {
      throw new ApiError(404, `Session not found: ${id}`);
    }
    return session;
  };

  const engineFor = (id: string): OrchestratorEngine => {
    requireSession(id);
    let engine = engines.get(id);
    if (!engine) {
      engine = new OrchestratorEngine(createProvider());
      engines.set(id, engine);
    }
    return engine;
  };

  const runLoop = (id: string): void => {
    if (loops.has(id)) {
      return;
    }
    const loop = new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    })
      .then(async () => {
        const engine = engineFor(id);
        while (getSession(id)?.status === "running") {
          await engine.tick(id);
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        loops.delete(id);
      });
    loops.set(id, loop);
  };

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ error: error.message }, error.status);
    }
    if (error instanceof SyntaxError) {
      return c.json({ error: "Request body must be valid JSON" }, 400);
    }
    const message = error instanceof Error ? error.message : "Request failed";
    const status = /not found/i.test(message) ? 404 : 409;
    return c.json({ error: message }, status);
  });

  app.get("/api/templates", (c) => c.json(listTemplates()));

  app.post("/api/sessions", async (c) => {
    const input = parseCreateBody(await c.req.json<CreateSessionBody>());
    const created = createSession(input);
    engines.set(created.session.id, new OrchestratorEngine(createProvider()));
    return c.json(created, 201);
  });

  app.get("/api/sessions/:id", (c) => {
    return c.json(sessionPayload(requireSession(c.req.param("id"))));
  });

  app.get("/api/sessions/:id/cost", (c) => {
    const id = c.req.param("id");
    requireSession(id);
    return c.json(sumSessionCost(id));
  });

  app.get("/api/sessions/:id/messages", (c) => {
    const id = c.req.param("id");
    requireSession(id);
    return c.json(listMessages(id));
  });

  app.post("/api/sessions/:id/:action", (c) => {
    const id = c.req.param("id");
    const engine = engineFor(id);
    const action = c.req.param("action");
    let session: Session;
    if (action === "start") {
      session = engine.startSession(id);
      runLoop(id);
    } else if (action === "pause") {
      session = engine.pause(id);
    } else if (action === "resume") {
      session = engine.resume(id);
      runLoop(id);
    } else if (action === "stop") {
      session = engine.stop(id);
    } else {
      throw new ApiError(404, `Unknown session action: ${action}`);
    }
    return c.json(session);
  });

  app.post("/api/sessions/:id/gates/:gateId/:decision", (c) => {
    const id = c.req.param("id");
    const engine = engineFor(id);
    const decision = c.req.param("decision");
    let session: Session;
    if (decision === "approve") {
      session = engine.approveGate(id, c.req.param("gateId"));
    } else if (decision === "reject") {
      session = engine.rejectGate(id, c.req.param("gateId"));
    } else {
      throw new ApiError(404, `Unknown gate decision: ${decision}`);
    }
    if (session.status === "running") {
      runLoop(id);
    }
    return c.json(session);
  });

  app.get("/api/sessions/:id/events", (c) => {
    const id = c.req.param("id");
    const engine = engineFor(id);
    return streamSSE(c, async (stream) => {
      const send = (event: SessionEvent) => {
        void stream.writeSSE({
          event: event.type,
          data: JSON.stringify(event),
        });
      };
      engine.events.on("event", send);
      const heartbeat = setInterval(() => {
        void stream.write(": heartbeat\n\n");
      }, 15_000);
      stream.onAbort(() => {
        clearInterval(heartbeat);
        engine.events.off("event", send);
      });
      await new Promise<void>((resolve) => stream.onAbort(resolve));
    });
  });

  return app;
}
