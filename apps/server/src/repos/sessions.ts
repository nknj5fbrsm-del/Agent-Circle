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

export function createSession(input: CreateSessionInput): {
  session: Session;
  agents: Agent[];
} {
  const db = getDb();
  const now = Date.now();
  const sessionId = randomUUID();

  const initialResult = isSunoSongwritingSession(input.agents)
    ? SUNO_RESULT_TEMPLATE
    : isAppSoftwareSession(input.agents)
      ? APP_RESULT_TEMPLATE
      : "";

  const insertSession = db.prepare(`
    INSERT INTO sessions (
      id, title, goal, topic, status, max_turns, max_agents, turn_count,
      soft_cost_usd, hard_cost_usd, pending_gate_json, result_markdown, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, NULL, ?, ?, ?)
  `);

  const insertAgent = db.prepare(`
    INSERT INTO agents (
      id, session_id, name, role, focus, avatar_key, status, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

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

  const tx = db.transaction(() => {
    insertSession.run(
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
      now
    );
    for (const agent of agents) {
      insertAgent.run(
        agent.id,
        agent.sessionId,
        agent.name,
        agent.role,
        agent.focus,
        agent.avatarKey,
        agent.status,
        agent.sortOrder
      );
    }
  });
  tx();

  const session = getSession(sessionId)!;
  return { session, agents };
}

export function getSession(id: string): Session | null {
  const row = getDb()
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(id) as SessionRow | undefined;
  return row ? rowToSession(row) : null;
}

export function listSessions(): Session[] {
  const rows = getDb()
    .prepare("SELECT * FROM sessions ORDER BY updated_at DESC, created_at DESC")
    .all() as SessionRow[];
  return rows.map(rowToSession);
}

export function deleteSession(id: string): boolean {
  const result = getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
  return result.changes > 0;
}

export function listAgents(sessionId: string): Agent[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM agents WHERE session_id = ? ORDER BY sort_order ASC"
    )
    .all(sessionId) as AgentRow[];
  return rows.map(rowToAgent);
}

export function insertAgent(
  sessionId: string,
  input: { name: string; role: string; focus: string; avatarKey: string }
): Agent {
  const db = getDb();
  const agent: Agent = {
    id: randomUUID(),
    sessionId,
    ...input,
    status: "waiting",
    sortOrder: listAgents(sessionId).length,
  };
  db.prepare(`
    INSERT INTO agents (
      id, session_id, name, role, focus, avatar_key, status, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    agent.id,
    agent.sessionId,
    agent.name,
    agent.role,
    agent.focus,
    agent.avatarKey,
    agent.status,
    agent.sortOrder
  );
  return agent;
}

export function updateAgentStatus(
  agentId: string,
  status: AgentStatus
): Agent {
  const db = getDb();
  db.prepare("UPDATE agents SET status = ? WHERE id = ?").run(status, agentId);
  const row = db
    .prepare("SELECT * FROM agents WHERE id = ?")
    .get(agentId) as AgentRow | undefined;
  if (!row) {
    throw new Error(`Agent not found: ${agentId}`);
  }
  return rowToAgent(row);
}

export function updateAgentFocus(agentId: string, focus: string): Agent {
  const db = getDb();
  db.prepare("UPDATE agents SET focus = ? WHERE id = ?").run(focus, agentId);
  const row = db
    .prepare("SELECT * FROM agents WHERE id = ?")
    .get(agentId) as AgentRow | undefined;
  if (!row) {
    throw new Error(`Agent not found: ${agentId}`);
  }
  return rowToAgent(row);
}

export function insertMessage(input: InsertMessageInput): Message {
  const db = getDb();
  const id = randomUUID();
  const createdAt = Date.now();

  db.prepare(`
    INSERT INTO messages (
      id, session_id, from_agent_id, to_agent_id, type, body, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.sessionId,
    input.fromAgentId,
    input.toAgentId,
    input.type,
    input.body,
    createdAt
  );

  db.prepare("UPDATE sessions SET updated_at = ? WHERE id = ?").run(
    createdAt,
    input.sessionId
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

export function listMessages(sessionId: string): Message[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC, rowid ASC"
    )
    .all(sessionId) as MessageRow[];
  return rows.map(rowToMessage);
}

export function setPendingGate(sessionId: string, gate: PendingGate): Session {
  const db = getDb();
  const now = Date.now();
  db.prepare(`
    UPDATE sessions
    SET pending_gate_json = ?, status = ?, updated_at = ?
    WHERE id = ?
  `).run(JSON.stringify(gate), "awaiting_approval", now, sessionId);
  return getSession(sessionId)!;
}

export function clearPendingGate(sessionId: string): Session {
  const db = getDb();
  const now = Date.now();
  db.prepare(`
    UPDATE sessions
    SET pending_gate_json = NULL, updated_at = ?
    WHERE id = ?
  `).run(now, sessionId);
  return getSession(sessionId)!;
}

export function updateSessionStatus(
  sessionId: string,
  status: SessionStatus
): Session {
  const db = getDb();
  const now = Date.now();
  db.prepare(`
    UPDATE sessions SET status = ?, updated_at = ? WHERE id = ?
  `).run(status, now, sessionId);
  return getSession(sessionId)!;
}

export function updateSessionResult(
  sessionId: string,
  resultMarkdown: string
): Session {
  const now = Date.now();
  getDb().prepare(`
    UPDATE sessions SET result_markdown = ?, updated_at = ? WHERE id = ?
  `).run(resultMarkdown, now, sessionId);
  return getSession(sessionId)!;
}

export function incrementTurn(sessionId: string): Session {
  const db = getDb();
  const now = Date.now();
  db.prepare(`
    UPDATE sessions
    SET turn_count = turn_count + 1, updated_at = ?
    WHERE id = ?
  `).run(now, sessionId);
  return getSession(sessionId)!;
}

export function increaseMaxTurns(
  sessionId: string,
  additionalTurns: number
): Session {
  const db = getDb();
  const now = Date.now();
  db.prepare(`
    UPDATE sessions
    SET max_turns = max_turns + ?, updated_at = ?
    WHERE id = ?
  `).run(additionalTurns, now, sessionId);
  return getSession(sessionId)!;
}

export function increaseHardCostLimit(
  sessionId: string,
  additionalCostUsd: number
): Session {
  const now = Date.now();
  getDb().prepare(`
    UPDATE sessions
    SET hard_cost_usd = hard_cost_usd + ?, updated_at = ?
    WHERE id = ?
  `).run(additionalCostUsd, now, sessionId);
  return getSession(sessionId)!;
}

export function startSessionRevision(
  sessionId: string,
  brief: string,
  anchorTurn: number
): Session {
  const now = Date.now();
  getDb().prepare(`
    UPDATE sessions
    SET revision_brief = ?, revision_anchor_turn = ?, updated_at = ?
    WHERE id = ?
  `).run(brief, anchorTurn, now, sessionId);
  return getSession(sessionId)!;
}

export function clearSessionRevision(sessionId: string): Session {
  const now = Date.now();
  getDb().prepare(`
    UPDATE sessions
    SET revision_brief = NULL, revision_anchor_turn = NULL, updated_at = ?
    WHERE id = ?
  `).run(now, sessionId);
  return getSession(sessionId)!;
}
