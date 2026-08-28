import { randomUUID } from "crypto";
import type {
  Agent,
  AgentStatus,
  Message,
  MessageType,
  PendingGate,
  Session,
  SessionStatus,
  Topic,
} from "@agent-circle/shared";
import { getDb } from "../db";
import {
  APP_RESULT_TEMPLATE,
  isAppSoftwareSession,
} from "../orchestrator/app-software-process";
import {
  isSunoSongwritingSession,
  SUNO_RESULT_TEMPLATE,
} from "../orchestrator/suno-prompt";

interface SessionRow {
  id: string;
  title: string;
  goal: string;
  topic: Topic;
  status: SessionStatus;
  max_turns: number;
  max_agents: number;
  soft_cost_usd: number;
  hard_cost_usd: number;
  turn_count: number;
  pending_gate_json: string | null;
  result_markdown: string;
  revision_brief: string | null;
  revision_anchor_turn: number | null;
  created_at: number;
  updated_at: number;
}

interface AgentRow {
  id: string;
  session_id: string;
  name: string;
  role: string;
  focus: string;
  avatar_key: string;
  status: AgentStatus;
  sort_order: number;
}

interface MessageRow {
  id: string;
  session_id: string;
  from_agent_id: string | null;
  to_agent_id: string | null;
  type: MessageType;
  body: string;
  created_at: number;
}

export interface CreateSessionInput {
  title: string;
  goal: string;
  topic: Topic;
  maxTurns: number;
  maxAgents: number;
  softCostUsd?: number;
  hardCostUsd?: number;
  agents: Array<{
    name: string;
    role: string;
    focus: string;
    avatarKey: string;
  }>;
}

export interface InsertMessageInput {
  sessionId: string;
  fromAgentId: string | null;
  toAgentId: string | null;
  type: MessageType;
  body: string;
}

function rowToSession(row: SessionRow): Session {
  let pendingGate: PendingGate | null | undefined = null;
  if (row.pending_gate_json) {
    pendingGate = JSON.parse(row.pending_gate_json) as PendingGate;
  }
  return {
    id: row.id,
    title: row.title,
    goal: row.goal,
    topic: row.topic,
    status: row.status,
    maxTurns: row.max_turns,
    maxAgents: row.max_agents,
    softCostUsd: row.soft_cost_usd,
    hardCostUsd: row.hard_cost_usd,
    turnCount: row.turn_count,
    pendingGate,
    resultMarkdown: row.result_markdown ?? "",
    revisionBrief: row.revision_brief ?? null,
    revisionAnchorTurn:
      typeof row.revision_anchor_turn === "number"
        ? row.revision_anchor_turn
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToAgent(row: AgentRow): Agent {
  return {
    id: row.id,
    sessionId: row.session_id,
    name: row.name,
    role: row.role,
    focus: row.focus,
    avatarKey: row.avatar_key,
    status: row.status,
    sortOrder: row.sort_order,
  };
}

function rowToMessage(row: MessageRow): Message {
  return {
    id: row.id,
    sessionId: row.session_id,
    fromAgentId: row.from_agent_id,
    toAgentId: row.to_agent_id,
    type: row.type,
    body: row.body,
    createdAt: row.created_at,
  };
}

export async function createSession(input: CreateSessionInput): Promise<{
  session: Session;
  agents: Agent[];
}> {
  const db = getDb();
  const now = Date.now();
  const sessionId = randomUUID();

  const initialResult = isSunoSongwritingSession(input.agents)
    ? SUNO_RESULT_TEMPLATE
    : isAppSoftwareSession(input.agents)
      ? APP_RESULT_TEMPLATE
      : "";

  const agents: Agent[] = input.agents.map((agent, index) => ({
    id: randomUUID(),
    sessionId,
    name: agent.name,
    role: agent.role,
    focus: agent.focus,
    avatarKey: agent.avatarKey,
    status: "waiting" as AgentStatus,
    sortOrder: index,
  }));

  await db.batch(
    [
      {
        sql: `
          INSERT INTO sessions (
            id, title, goal, topic, status, max_turns, max_agents, turn_count,
            soft_cost_usd, hard_cost_usd, pending_gate_json, result_markdown, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, NULL, ?, ?, ?)
        `,
        args: [
          sessionId,
          input.title,
          input.goal,
          input.topic,
          "paused",
          input.maxTurns,
          input.maxAgents,
          input.softCostUsd ?? 0.5,
          input.hardCostUsd ?? 2,
          initialResult,
          now,
          now,
        ],
      },
      ...agents.map((agent) => ({
        sql: `
          INSERT INTO agents (
            id, session_id, name, role, focus, avatar_key, status, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          agent.id,
          agent.sessionId,
          agent.name,
          agent.role,
          agent.focus,
          agent.avatarKey,
          agent.status,
          agent.sortOrder,
        ],
      })),
    ],
    "write"
  );

  const session = await getSession(sessionId);
  if (!session) {
    throw new Error(`Session not found after create: ${sessionId}`);
  }
  return { session, agents };
}

export async function getSession(id: string): Promise<Session | null> {
  const result = await getDb().execute({
    sql: "SELECT * FROM sessions WHERE id = ?",
    args: [id],
  });
  const row = result.rows[0] as unknown as SessionRow | undefined;
  return row ? rowToSession(row) : null;
}

export async function listSessions(): Promise<Session[]> {
  const result = await getDb().execute(
    "SELECT * FROM sessions ORDER BY updated_at DESC, created_at DESC"
  );
  return (result.rows as unknown as SessionRow[]).map(rowToSession);
}

export async function deleteSession(id: string): Promise<boolean> {
  const result = await getDb().execute({
    sql: "DELETE FROM sessions WHERE id = ?",
    args: [id],
  });
  return result.rowsAffected > 0;
}

export async function listAgents(sessionId: string): Promise<Agent[]> {
  const result = await getDb().execute({
    sql: "SELECT * FROM agents WHERE session_id = ? ORDER BY sort_order ASC",
    args: [sessionId],
  });
  return (result.rows as unknown as AgentRow[]).map(rowToAgent);
}

export async function insertAgent(
  sessionId: string,
  input: { name: string; role: string; focus: string; avatarKey: string }
): Promise<Agent> {
  const existing = await listAgents(sessionId);
  const agent: Agent = {
    id: randomUUID(),
    sessionId,
    ...input,
    status: "waiting",
    sortOrder: existing.length,
  };
  await getDb().execute({
    sql: `
      INSERT INTO agents (
        id, session_id, name, role, focus, avatar_key, status, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      agent.id,
      agent.sessionId,
      agent.name,
      agent.role,
      agent.focus,
      agent.avatarKey,
      agent.status,
      agent.sortOrder,
    ],
  });
  return agent;
}

export async function updateAgentStatus(
  agentId: string,
  status: AgentStatus
): Promise<Agent> {
  await getDb().execute({
    sql: "UPDATE agents SET status = ? WHERE id = ?",
    args: [status, agentId],
  });
  const result = await getDb().execute({
    sql: "SELECT * FROM agents WHERE id = ?",
    args: [agentId],
  });
  const row = result.rows[0] as unknown as AgentRow | undefined;
  if (!row) {
    throw new Error(`Agent not found: ${agentId}`);
  }
  return rowToAgent(row);
}

export async function updateAgentFocus(
  agentId: string,
  focus: string
): Promise<Agent> {
  await getDb().execute({
    sql: "UPDATE agents SET focus = ? WHERE id = ?",
    args: [focus, agentId],
  });
  const result = await getDb().execute({
    sql: "SELECT * FROM agents WHERE id = ?",
    args: [agentId],
  });
  const row = result.rows[0] as unknown as AgentRow | undefined;
  if (!row) {
    throw new Error(`Agent not found: ${agentId}`);
  }
  return rowToAgent(row);
}

export async function insertMessage(
  input: InsertMessageInput
): Promise<Message> {
  const id = randomUUID();
  const createdAt = Date.now();

  await getDb().batch(
    [
      {
        sql: `
          INSERT INTO messages (
            id, session_id, from_agent_id, to_agent_id, type, body, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          id,
          input.sessionId,
          input.fromAgentId,
          input.toAgentId,
          input.type,
          input.body,
          createdAt,
        ],
      },
      {
        sql: "UPDATE sessions SET updated_at = ? WHERE id = ?",
        args: [createdAt, input.sessionId],
      },
    ],
    "write"
  );

  return {
    id,
    sessionId: input.sessionId,
    fromAgentId: input.fromAgentId,
    toAgentId: input.toAgentId,
    type: input.type,
    body: input.body,
    createdAt,
  };
}

export async function listMessages(sessionId: string): Promise<Message[]> {
  const result = await getDb().execute({
    sql: "SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC, rowid ASC",
    args: [sessionId],
  });
  return (result.rows as unknown as MessageRow[]).map(rowToMessage);
}

export async function setPendingGate(
  sessionId: string,
  gate: PendingGate
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET pending_gate_json = ?, status = ?, updated_at = ?
      WHERE id = ?
    `,
    args: [JSON.stringify(gate), "awaiting_approval", now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function clearPendingGate(sessionId: string): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET pending_gate_json = NULL, updated_at = ?
      WHERE id = ?
    `,
    args: [now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function updateSessionStatus(
  sessionId: string,
  status: SessionStatus
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: "UPDATE sessions SET status = ?, updated_at = ? WHERE id = ?",
    args: [status, now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function updateSessionResult(
  sessionId: string,
  resultMarkdown: string
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: "UPDATE sessions SET result_markdown = ?, updated_at = ? WHERE id = ?",
    args: [resultMarkdown, now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function incrementTurn(sessionId: string): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET turn_count = turn_count + 1, updated_at = ?
      WHERE id = ?
    `,
    args: [now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function increaseMaxTurns(
  sessionId: string,
  additionalTurns: number
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET max_turns = max_turns + ?, updated_at = ?
      WHERE id = ?
    `,
    args: [additionalTurns, now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function increaseHardCostLimit(
  sessionId: string,
  additionalCostUsd: number
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET hard_cost_usd = hard_cost_usd + ?, updated_at = ?
      WHERE id = ?
    `,
    args: [additionalCostUsd, now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function startSessionRevision(
  sessionId: string,
  brief: string,
  anchorTurn: number
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET revision_brief = ?, revision_anchor_turn = ?, updated_at = ?
      WHERE id = ?
    `,
    args: [brief, anchorTurn, now, sessionId],
  });
  return (await getSession(sessionId))!;
}

export async function clearSessionRevision(
  sessionId: string
): Promise<Session> {
  const now = Date.now();
  await getDb().execute({
    sql: `
      UPDATE sessions
      SET revision_brief = NULL, revision_anchor_turn = NULL, updated_at = ?
      WHERE id = ?
    `,
    args: [now, sessionId],
  });
  return (await getSession(sessionId))!;
}
