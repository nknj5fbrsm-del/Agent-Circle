import type { Agent, Message, Session, Topic } from "@agent-circle/shared";

export interface AgentDraft {
  name: string;
  role: string;
  focus: string;
  avatarKey: string;
}

export interface TeamTemplate {
  id: string;
  name: string;
  agents: AgentDraft[];
}

export interface CreateSessionInput {
  title: string;
  goal: string;
  topic: Topic;
  agents: AgentDraft[];
  maxTurns: number;
  maxAgents: number;
  softCostUsd: number;
  hardCostUsd: number;
}

export interface SessionPayload {
  session: Session;
  agents: Agent[];
}

export interface SessionCostSummary {
  usd: number;
  unknown: boolean;
  tokens: {
    input: number;
    output: number;
    cached: number;
    thinking: number;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Anfrage fehlgeschlagen (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  templates: () => request<TeamTemplate[]>("/api/templates"),
  createSession: (input: CreateSessionInput) =>
    request<SessionPayload>("/api/sessions", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  session: (sessionId: string) =>
    request<SessionPayload>(`/api/sessions/${sessionId}`),
  sessionCost: (sessionId: string) =>
    request<SessionCostSummary>(`/api/sessions/${sessionId}/cost`),
  sessionMessages: (sessionId: string) =>
    request<Message[]>(`/api/sessions/${sessionId}/messages`),
  action: (sessionId: string, action: "start" | "pause" | "resume" | "stop") =>
    request<Session>(`/api/sessions/${sessionId}/${action}`, { method: "POST" }),
  decideGate: (sessionId: string, gateId: string, decision: "approve" | "reject") =>
    request<Session>(`/api/sessions/${sessionId}/gates/${gateId}/${decision}`, {
      method: "POST",
    }),
};
