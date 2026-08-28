export type Topic = "project" | "brainstorm";
export type SessionStatus =
  | "running"
  | "paused"
  | "awaiting_approval"
  | "done"
  | "error"
  | "limit_reached";
export type AgentStatus = "waiting" | "speaking" | "error";
export type MessageType =
  | "idea"
  | "critique"
  | "question"
  | "decision"
  | "system"
  | "user";
export type GateKind =
  | "spawn_agent"
  | "focus_change"
  | "finish"
  | "continue_limits"
  | "continue_cost"
  | "ask_user";

export interface Session {
  id: string;
  title: string;
  goal: string;
  topic: Topic;
  status: SessionStatus;
  maxTurns: number;
  maxAgents: number;
  softCostUsd: number;
  hardCostUsd: number;
  turnCount: number;
  pendingGate?: PendingGate | null;
  resultMarkdown: string;
  /** Nutzer-Brief für laufende/zuletzt gestartete Revision; null = keine Revision aktiv. */
  revisionBrief: string | null;
  /** turnCount beim Start der Revision; null = keine Revision aktiv. */
  revisionAnchorTurn: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PendingGate {
  id: string;
  kind: GateKind;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface Agent {
  id: string;
  sessionId: string;
  name: string;
  role: string;
  focus: string;
  avatarKey: string; // letter/color key
  status: AgentStatus;
  sortOrder: number;
}

export interface Message {
  id: string;
  sessionId: string;
  fromAgentId: string | null;
  toAgentId: string | null; // null = broadcast
  type: MessageType;
  body: string;
  createdAt: number;
}

export interface UsageBreakdown {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  modelVersion: string;
}

export interface CostEntry {
  id: string;
  sessionId: string;
  turnIndex: number;
  agentId: string | null;
  usage: UsageBreakdown;
  costUsd: number | null; // null = unknown model
  createdAt: number;
}

export interface SessionEvent {
  type:
    | "session_updated"
    | "agent_updated"
    | "message_created"
    | "cost_updated"
    | "gate_pending"
    | "error";
  payload: unknown;
}
