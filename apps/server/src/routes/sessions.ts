import type { Agent, Session, Topic } from "@agent-circle/shared";
import { Hono } from "hono";
import { OrchestratorEngine, DEFAULT_MAX_AGENTS, DEFAULT_MAX_TURNS } from "../orchestrator/engine";
import { scheduleSessionRun } from "../orchestrator/session-runner";
import { getTemplate, listTemplates, suggestTeam } from "../orchestrator/templates";
import { suggestTeamWithLlm } from "../orchestrator/suggest-team";
import { createGeminiProvider, createGeminiTextClient } from "../providers/gemini";
import { createMockProvider } from "../providers/mock";
import type { LlmProvider } from "../providers/types";
import { sumSessionCost } from "../cost/ledger";
import {
  createSession,
  deleteSession,
  getSession,
  listAgents,
  listMessages,
  listSessions,
} from "../repos/sessions";
import type { TeamSuggestTextClient } from "../orchestrator/suggest-team";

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
    envCostDefault("SOFT_COST_USD", 0.5)
  );
  const hardCostUsd = positiveNumber(
    body.hardCostUsd,
    "hardCostUsd",
    envCostDefault("HARD_COST_USD", 2)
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

async function sessionPayload(
  session: Session
): Promise<{ session: Session; agents: Agent[] }> {
  return { session, agents: await listAgents(session.id) };
}

function teamSuggestClientFromEnv(): TeamSuggestTextClient | null {
  const provider = process.env.LLM_PROVIDER ?? "mock";
  if (provider !== "gemini") {
    return null;
  }
  try {
    return createGeminiTextClient();
  } catch {
    return null;
  }
}

export function createSessionApp(options?: {
  providerFactory?: () => LlmProvider;
  teamSuggestClient?: TeamSuggestTextClient | null;
}): Hono {
  const app = new Hono();
  const createProvider = options?.providerFactory ?? providerFromEnv;
  const teamSuggestClient =
    options?.teamSuggestClient === undefined
      ? teamSuggestClientFromEnv()
      : options.teamSuggestClient;

  const createEngine = () => new OrchestratorEngine(createProvider());

  const requireSession = async (id: string): Promise<Session> => {
    const session = await getSession(id);
    if (!session) {
      throw new ApiError(404, `Session not found: ${id}`);
    }
    return session;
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

  app.get("/api/templates/suggest", async (c) => {
    const goal = c.req.query("goal") ?? "";
    const topic = c.req.query("topic") === "project" ? "project" : "brainstorm";
    const template = await suggestTeamWithLlm(goal, topic, teamSuggestClient);
    return c.json(template);
  });

  app.get("/api/sessions", async (c) => c.json(await listSessions()));

  app.post("/api/sessions", async (c) => {
    const input = parseCreateBody(await c.req.json<CreateSessionBody>());
    const created = await createSession(input);
    return c.json(created, 201);
  });

  app.delete("/api/sessions/:id", async (c) => {
    const id = c.req.param("id");
    await requireSession(id);
    await deleteSession(id);
    return c.body(null, 204);
  });

  app.get("/api/sessions/:id", async (c) => {
    const session = await requireSession(c.req.param("id"));
    return c.json(await sessionPayload(session));
  });

  app.get("/api/sessions/:id/cost", async (c) => {
    const id = c.req.param("id");
    await requireSession(id);
    return c.json(await sumSessionCost(id));
  });

  app.get("/api/sessions/:id/messages", async (c) => {
    const id = c.req.param("id");
    await requireSession(id);
    return c.json(await listMessages(id));
  });

  app.get("/api/sessions/:id/poll", async (c) => {
    const id = c.req.param("id");
    const session = await requireSession(id);
    const messageAfter = Number(c.req.query("messageAfter") ?? 0);
    const agents = await listAgents(id);
    const messages = await listMessages(id);
    const newMessages =
      messageAfter > 0
        ? messages.filter((message) => message.createdAt > messageAfter)
        : messages;
    const cost = await sumSessionCost(id);
    return c.json({
      session,
      agents,
      messages: newMessages,
      cost,
    });
  });

  app.post("/api/sessions/:id/tick", async (c) => {
    const id = c.req.param("id");
    const session = await requireSession(id);
    if (session.status !== "running" || session.pendingGate) {
      return c.json(session);
    }
    const engine = createEngine();
    await engine.tick(id);
    const updated = await getSession(id);
    if (updated?.status === "running" && !updated.pendingGate) {
      scheduleSessionRun(id, createEngine);
    }
    return c.json(updated ?? session);
  });

  app.post("/api/sessions/:id/revise", async (c) => {
    const id = c.req.param("id");
    await requireSession(id);
    const body = await c.req.json<{ brief?: unknown; extraTurns?: unknown }>();
    const brief = requiredText(body.brief, "brief");
    const extraTurns = positiveInteger(body.extraTurns, "extraTurns", 15);
    if (extraTurns < 5 || extraTurns > 50) {
      throw new ApiError(400, "extraTurns must be between 5 and 50");
    }
    try {
      const engine = createEngine();
      const session = await engine.revise(id, { brief, extraTurns });
      scheduleSessionRun(id, createEngine);
      return c.json(session);
    } catch (reason) {
      const message =
        reason instanceof Error ? reason.message : "Revision fehlgeschlagen";
      throw new ApiError(409, message);
    }
  });

  app.post("/api/sessions/:id/:action", async (c) => {
    const id = c.req.param("id");
    const engine = createEngine();
    const action = c.req.param("action");
    let session: Session;
    if (action === "start") {
      session = await engine.startSession(id);
      scheduleSessionRun(id, createEngine);
    } else if (action === "pause") {
      session = await engine.pause(id);
    } else if (action === "resume") {
      session = await engine.resume(id);
      scheduleSessionRun(id, createEngine);
    } else if (action === "stop") {
      session = await engine.stop(id);
    } else {
      throw new ApiError(404, `Unknown session action: ${action}`);
    }
    return c.json(session);
  });

  app.post("/api/sessions/:id/gates/:gateId/:decision", async (c) => {
    const id = c.req.param("id");
    const engine = createEngine();
    const decision = c.req.param("decision");
    const gateId = c.req.param("gateId");
    let answer: string | undefined;
    if (decision === "approve") {
      const body = await c.req
        .json<{ answer?: unknown }>()
        .catch(() => ({} as { answer?: unknown }));
      if (typeof body.answer === "string" && body.answer.trim()) {
        answer = body.answer.trim();
      }
    }
    let session: Session;
    try {
      if (decision === "approve") {
        session = await engine.approveGate(id, gateId, { answer });
      } else if (decision === "reject") {
        session = await engine.rejectGate(id, gateId);
      } else {
        throw new ApiError(404, `Unknown gate decision: ${decision}`);
      }
    } catch (reason) {
      const message =
        reason instanceof Error ? reason.message : "Freigabe fehlgeschlagen";
      throw new ApiError(409, message);
    }
    if (session.status === "running") {
      scheduleSessionRun(id, createEngine);
    }
    return c.json(session);
  });

  return app;
}
