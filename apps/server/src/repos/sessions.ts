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

interface SessionRow {
  id: string;
  title: string;
  goal: string;
  topic: Topic;
  status: SessionStatus;
  max_turns: number;
  max_agents: number;
  turn_count: number;
  pending_gate_json: string | null;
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

export interface CreateSessionInput {
  title: string;
  goal: string;
  topic: Topic;
  maxTurns: number;
  maxAgents: number;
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
    turnCount: row.turn_count,
    pendingGate,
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

export function createSession(input: CreateSessionInput): {
  session: Session;
  agents: Agent[];
} {
  const db = getDb();
  const now = Date.now();
  const sessionId = randomUUID();

  const insertSession = db.prepare(`
    INSERT INTO sessions (
      id, title, goal, topic, status, max_turns, max_agents, turn_count,
      pending_gate_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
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

export function listAgents(sessionId: string): Agent[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM agents WHERE session_id = ? ORDER BY sort_order ASC"
    )
    .all(sessionId) as AgentRow[];
  return rows.map(rowToAgent);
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
