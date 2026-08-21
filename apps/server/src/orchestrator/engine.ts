import { randomUUID } from "crypto";
import { EventEmitter } from "events";
import type {
  Agent,
  GateKind,
  PendingGate,
  Session,
  SessionEvent,
} from "@agent-circle/shared";
import type { LlmProvider } from "../providers/types";
import { recordCost, sumSessionCost } from "../cost/ledger";
import {
  clearPendingGate,
  getSession,
  increaseHardCostLimit,
  increaseMaxTurns,
  incrementTurn,
  insertAgent,
  insertMessage,
  listAgents,
  listMessages,
  setPendingGate,
  updateAgentFocus,
  updateAgentStatus,
  updateSessionStatus,
} from "../repos/sessions";
import { buildContext } from "./context";

export const DEFAULT_MAX_TURNS = 100;
export const DEFAULT_MAX_AGENTS = 8;

const gateKinds = new Set<GateKind>([
  "spawn_agent",
  "focus_change",
  "finish",
  "continue_limits",
]);

interface GateProposal {
  gate: GateKind;
  summary: string;
  payload: Record<string, unknown>;
}

function hasNonEmptyString(
  payload: Record<string, unknown>,
  key: string
): boolean {
  return typeof payload[key] === "string" && payload[key].length > 0;
}

function isValidGateProposal(
  proposal: GateProposal,
  agents: Agent[]
): boolean {
  if (proposal.gate === "spawn_agent") {
    return (
      hasNonEmptyString(proposal.payload, "name") &&
      hasNonEmptyString(proposal.payload, "role") &&
      hasNonEmptyString(proposal.payload, "focus")
    );
  }
  if (proposal.gate === "focus_change") {
    return (
      hasNonEmptyString(proposal.payload, "agentId") &&
      hasNonEmptyString(proposal.payload, "focus") &&
      agents.some((agent) => agent.id === proposal.payload.agentId)
    );
  }
  if (proposal.gate === "continue_limits") {
    const additionalTurns = proposal.payload.additionalTurns;
    return (
      typeof additionalTurns === "number" &&
      Number.isInteger(additionalTurns) &&
      additionalTurns > 0
    );
  }
  return true;
}

/**
 * Models may request approval with raw JSON or a JSON fence:
 * { "gate": "spawn_agent"|"focus_change"|"finish"|"continue_limits",
 *   "summary": "…", "payload": { … } }
 */
export function parseGateProposal(text: string): GateProposal | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced?.[1] ?? trimmed;
  try {
    const parsed = JSON.parse(candidate) as Partial<GateProposal>;
    if (
      typeof parsed.gate !== "string" ||
      !gateKinds.has(parsed.gate as GateKind) ||
      typeof parsed.summary !== "string" ||
      !parsed.payload ||
      typeof parsed.payload !== "object" ||
      Array.isArray(parsed.payload)
    ) {
      return null;
    }
    return parsed as GateProposal;
  } catch {
    return null;
  }
}

export class OrchestratorEngine {
  readonly events = new EventEmitter();
  private readonly flights = new Map<string, Promise<void>>();

  constructor(private readonly provider: LlmProvider) {}

  startSession(sessionId: string): Session {
    this.assertNoPendingGate(this.requireSession(sessionId));
    return this.setStatus(sessionId, "running");
  }

  pause(sessionId: string): Session {
    const session = this.requireSession(sessionId);
    if (session.pendingGate || session.status === "awaiting_approval") {
      return session;
    }
    return this.setStatus(sessionId, "paused");
  }

  resume(sessionId: string): Session {
    const session = this.requireSession(sessionId);
    this.assertNoPendingGate(session);
    return this.setStatus(sessionId, "running");
  }

  stop(sessionId: string): Session {
    return this.setStatus(sessionId, "done");
  }

  async tick(sessionId: string): Promise<void> {
    const previous = this.flights.get(sessionId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(() => this.runTick(sessionId));
    this.flights.set(sessionId, current);
    try {
      await current;
    } finally {
      if (this.flights.get(sessionId) === current) {
        this.flights.delete(sessionId);
      }
    }
  }

  approveGate(sessionId: string, gateId: string): Session {
    const session = this.requireSession(sessionId);
    const gate = session.pendingGate;
    if (!gate || gate.id !== gateId) {
      throw new Error(`Pending gate not found: ${gateId}`);
    }

    if (gate.kind === "finish") {
      clearPendingGate(sessionId);
      return this.setStatus(sessionId, "done");
    }
    if (gate.kind === "spawn_agent") {
      const agents = listAgents(sessionId);
      if (agents.length >= session.maxAgents) {
        clearPendingGate(sessionId);
        return this.setStatus(sessionId, "running");
      }
      const name = this.requiredString(gate.payload, "name");
      const agent = insertAgent(sessionId, {
        name,
        role: this.requiredString(gate.payload, "role"),
        focus: this.requiredString(gate.payload, "focus"),
        avatarKey:
          typeof gate.payload.avatarKey === "string"
            ? gate.payload.avatarKey
            : name.slice(0, 1).toUpperCase(),
      });
      this.emit({ type: "agent_updated", payload: agent });
    } else if (gate.kind === "focus_change") {
      const agent = updateAgentFocus(
        this.requiredString(gate.payload, "agentId"),
        this.requiredString(gate.payload, "focus")
      );
      this.emit({ type: "agent_updated", payload: agent });
    } else if (gate.kind === "continue_limits") {
      const requested = gate.payload.additionalTurns;
      const additionalTurns =
        typeof requested === "number" && Number.isInteger(requested) && requested > 0
          ? requested
          : DEFAULT_MAX_TURNS;
      increaseMaxTurns(sessionId, additionalTurns);
    } else {
      const requested = gate.payload.additionalCostUsd;
      const additionalCostUsd =
        typeof requested === "number" && Number.isFinite(requested) && requested > 0
          ? requested
          : 5;
      increaseHardCostLimit(sessionId, additionalCostUsd);
    }

    clearPendingGate(sessionId);
    return this.setStatus(sessionId, "running");
  }

  rejectGate(sessionId: string, gateId: string): Session {
    const session = this.requireSession(sessionId);
    if (!session.pendingGate || session.pendingGate.id !== gateId) {
      throw new Error(`Pending gate not found: ${gateId}`);
    }
    const wasCostGate = session.pendingGate.kind === "continue_cost";
    clearPendingGate(sessionId);
    return this.setStatus(sessionId, wasCostGate ? "paused" : "running");
  }

  private async runTick(sessionId: string): Promise<void> {
    let session = this.requireSession(sessionId);
    if (session.pendingGate || session.status === "awaiting_approval") {
      return;
    }
    if (session.status !== "running") {
      return;
    }
    if (session.turnCount >= session.maxTurns) {
      this.reachTurnLimit(session);
      return;
    }
    if (sumSessionCost(sessionId).usd >= session.hardCostUsd) {
      this.reachCostLimit(session, sumSessionCost(sessionId).usd);
      return;
    }

    const agents = listAgents(sessionId);
    if (agents.length === 0) {
      throw new Error(`Session has no agents: ${sessionId}`);
    }
    const agent = agents[session.turnCount % agents.length];
    updateAgentStatus(agent.id, "speaking");
    this.emit({ type: "agent_updated", payload: { ...agent, status: "speaking" } });

    try {
      const result = await this.provider.complete(
        buildContext(session, agent, agents, listMessages(sessionId))
      );
      const costEntry = recordCost({
        sessionId,
        turnIndex: session.turnCount,
        agentId: agent.id,
        usage: result.usage,
      });
      this.emit({ type: "cost_updated", payload: costEntry });

      const proposal = parseGateProposal(result.text);
      if (proposal && isValidGateProposal(proposal, agents)) {
        const gate: PendingGate = {
          id: randomUUID(),
          kind: proposal.gate,
          summary: proposal.summary,
          payload: proposal.payload,
          createdAt: Date.now(),
        };
        session = setPendingGate(sessionId, gate);
        this.emit({ type: "gate_pending", payload: gate });
      } else {
        const message = insertMessage({
          sessionId,
          fromAgentId: agent.id,
          toAgentId: null,
          type: "idea",
          body: result.text,
        });
        this.emit({ type: "message_created", payload: message });
      }

      session = incrementTurn(sessionId);
      const totalCost = sumSessionCost(sessionId).usd;
      if (totalCost >= session.hardCostUsd) {
        session = this.reachCostLimit(session, totalCost);
      } else if (session.status === "running" && session.turnCount >= session.maxTurns) {
        session = this.reachTurnLimit(session);
      }
      this.emit({ type: "session_updated", payload: session });
    } catch (error) {
      const failedAgent = updateAgentStatus(agent.id, "error");
      const failedSession = updateSessionStatus(sessionId, "paused");
      this.emit({ type: "agent_updated", payload: failedAgent });
      this.emit({
        type: "error",
        payload: error instanceof Error ? error.message : String(error),
      });
      this.emit({ type: "session_updated", payload: failedSession });
      throw error;
    } finally {
      const currentAgent = listAgents(sessionId).find((item) => item.id === agent.id);
      if (currentAgent?.status === "speaking") {
        const waitingAgent = updateAgentStatus(agent.id, "waiting");
        this.emit({ type: "agent_updated", payload: waitingAgent });
      }
    }
  }

  private reachTurnLimit(session: Session): Session {
    if (!session.pendingGate) {
      const gate: PendingGate = {
        id: randomUUID(),
        kind: "continue_limits",
        summary: `Über das Limit von ${session.maxTurns} Zügen hinaus fortfahren?`,
        payload: { additionalTurns: DEFAULT_MAX_TURNS },
        createdAt: Date.now(),
      };
      setPendingGate(session.id, gate);
      this.emit({ type: "gate_pending", payload: gate });
    }
    return this.setStatus(session.id, "limit_reached");
  }

  private reachCostLimit(session: Session, totalCostUsd: number): Session {
    const gate: PendingGate = {
      id: randomUUID(),
      kind: "continue_cost",
      summary: `Kostenlimit von $${session.hardCostUsd.toFixed(2)} erreicht (aktuell $${totalCostUsd.toFixed(2)}). Limit um $5.00 erhöhen?`,
      payload: { additionalCostUsd: 5 },
      createdAt: Date.now(),
    };
    setPendingGate(session.id, gate);
    this.emit({ type: "gate_pending", payload: gate });
    return this.setStatus(session.id, "limit_reached");
  }

  private requireSession(sessionId: string): Session {
    const session = getSession(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    return session;
  }

  private assertNoPendingGate(session: Session): void {
    if (session.pendingGate || session.status === "awaiting_approval") {
      throw new Error(
        `Session cannot run while a pending gate awaits approval: ${session.id}`
      );
    }
  }

  private setStatus(
    sessionId: string,
    status: Session["status"]
  ): Session {
    const session = updateSessionStatus(sessionId, status);
    this.emit({ type: "session_updated", payload: session });
    return session;
  }

  private requiredString(
    payload: Record<string, unknown>,
    key: string
  ): string {
    const value = payload[key];
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(`Gate payload requires ${key}`);
    }
    return value;
  }

  private emit(event: SessionEvent): void {
    this.events.emit("event", event);
  }
}
