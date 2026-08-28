import { randomUUID } from "crypto";
import type { Agent, GateKind, PendingGate, Session } from "@agent-circle/shared";
import type { LlmProvider } from "../providers/types";
import { recordCost, sumSessionCost } from "../cost/ledger";
import {
  clearPendingGate,
  clearSessionRevision,
  getSession,
  increaseHardCostLimit,
  increaseMaxTurns,
  incrementTurn,
  insertAgent,
  insertMessage,
  listAgents,
  listMessages,
  setPendingGate,
  startSessionRevision,
  updateAgentFocus,
  updateAgentStatus,
  updateSessionResult,
  updateSessionStatus,
} from "../repos/sessions";
import {
  canUpdateAppResult,
  getAppCreativePhase,
  isAppDecisionLogComplete,
  isAppSoftwareSession,
  listMissingAppDecisionMarkers,
  APP_ASSEMBLER_NAME,
} from "./app-software-process";
import { buildContext } from "./context";
import {
  evaluateStructuredFinish,
  extractFinishIntent,
} from "./finish-guard";
import {
  extractJsonStringField,
  extractResultMarkdown,
  parseJsonObject as parseJsonObjectRobust,
} from "./json-parse";
import {
  canUpdateSunoResult,
  getSunoCreativePhase,
  isDecisionLogComplete,
  isSunoSongwritingSession,
  listMissingSunoDecisionMarkers,
} from "./suno-prompt";
import { resolveTimelineBody, resolveTimelineType } from "./timeline";

export const DEFAULT_MAX_TURNS = 40;
export const DEFAULT_MAX_AGENTS = 8;

const gateKinds = new Set<GateKind>([
  "spawn_agent",
  "focus_change",
  "finish",
  "continue_limits",
  "ask_user",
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
  if (proposal.gate === "ask_user") {
    const question =
      typeof proposal.payload.question === "string"
        ? proposal.payload.question.trim()
        : proposal.summary.trim();
    return question.length > 0;
  }
  return true;
}

export function parseGateProposal(text: string): GateProposal | null {
  const parsed = parseJsonObject(text);
  if (!parsed) return null;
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
  return parsed as unknown as GateProposal;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  return parseJsonObjectRobust(text);
}

export function parseAgentOutput(text: string): {
  gate: GateProposal | null;
  result: string | null;
  message: string | null;
} {
  const parsed = parseJsonObject(text);
  if (!parsed) {
    const recoveredResult = extractResultMarkdown(text);
    const recoveredMessage = extractJsonStringField(text, "message");
    return {
      gate: null,
      result: recoveredResult,
      message: recoveredMessage ?? (recoveredResult ? "Ergebnis aktualisiert." : text),
    };
  }
  const result = typeof parsed.result === "string" ? parsed.result : null;
  const message =
    typeof parsed.message === "string" && parsed.message.trim().length > 0
      ? parsed.message
      : null;
  return {
    gate: parseGateProposal(text),
    result,
    message,
  };
}

function looksLikeJsonBlob(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") || !trimmed.includes('"gate"')) {
    return false;
  }
  return trimmed.includes('"result"') || trimmed.length > 400;
}

export class OrchestratorEngine {
  private readonly flights = new Map<string, Promise<void>>();

  constructor(private readonly provider: LlmProvider) {}

  async startSession(sessionId: string): Promise<Session> {
    this.assertNoPendingGate(await this.requireSession(sessionId));
    return this.setStatus(sessionId, "running");
  }

  async pause(sessionId: string): Promise<Session> {
    const session = await this.requireSession(sessionId);
    if (session.pendingGate || session.status === "awaiting_approval") {
      return session;
    }
    return this.setStatus(sessionId, "paused");
  }

  async resume(sessionId: string): Promise<Session> {
    const session = await this.requireSession(sessionId);
    this.assertNoPendingGate(session);
    return this.setStatus(sessionId, "running");
  }

  async stop(sessionId: string): Promise<Session> {
    await clearSessionRevision(sessionId);
    return this.setStatus(sessionId, "done");
  }

  async revise(
    sessionId: string,
    input: { brief: string; extraTurns: number }
  ): Promise<Session> {
    const session = await this.requireSession(sessionId);
    const revisable =
      session.status === "done" ||
      session.status === "error" ||
      session.status === "limit_reached";
    if (!revisable) {
      throw new Error(
        "Revision nur bei abgeschlossenen oder limitierten Sessions möglich"
      );
    }
    if (session.pendingGate) {
      await clearPendingGate(sessionId);
    }

    const brief = input.brief.trim();
    if (!brief) {
      throw new Error("Änderungswünsche dürfen nicht leer sein");
    }
    const extraTurns = input.extraTurns;
    if (!Number.isInteger(extraTurns) || extraTurns < 5 || extraTurns > 50) {
      throw new Error("extraTurns must be an integer between 5 and 50");
    }

    await startSessionRevision(sessionId, brief, session.turnCount);
    await increaseMaxTurns(sessionId, extraTurns);
    await insertMessage({
      sessionId,
      fromAgentId: null,
      toAgentId: null,
      type: "system",
      body: `Revision gestartet (+${extraTurns} Züge).\n\nÄnderungswünsche:\n${brief}`,
    });

    return this.setStatus(sessionId, "running");
  }

  async tick(sessionId: string): Promise<void> {
    const previous = this.flights.get(sessionId) ?? Promise.resolve();
    const current = previous
      .catch(() => undefined)
      .then(() => this.runTick(sessionId));
    this.flights.set(sessionId, current);
    try {
      await current;
    } finally {
      if (this.flights.get(sessionId) === current) {
        this.flights.delete(sessionId);
      }
    }
  }

  async approveGate(
    sessionId: string,
    gateId: string,
    options: { answer?: string } = {}
  ): Promise<Session> {
    const session = await this.requireSession(sessionId);
    const gate = session.pendingGate;
    if (!gate || gate.id !== gateId) {
      throw new Error(`Pending gate not found: ${gateId}`);
    }

    if (gate.kind === "finish") {
      await clearPendingGate(sessionId);
      await clearSessionRevision(sessionId);
      return this.setStatus(sessionId, "done");
    }
    if (gate.kind === "ask_user") {
      const answer = options.answer?.trim() ?? "";
      if (!answer) {
        throw new Error("Antwort darf nicht leer sein");
      }
      const fromAgentId =
        typeof gate.payload.fromAgentId === "string"
          ? gate.payload.fromAgentId
          : null;
      await insertMessage({
        sessionId,
        fromAgentId: null,
        toAgentId: fromAgentId,
        type: "user",
        body: answer,
      });
      await clearPendingGate(sessionId);
      return this.setStatus(sessionId, "running");
    }
    if (gate.kind === "spawn_agent") {
      const agents = await listAgents(sessionId);
      if (agents.length >= session.maxAgents) {
        await clearPendingGate(sessionId);
        return this.setStatus(sessionId, "running");
      }
      const name = this.requiredString(gate.payload, "name");
      await insertAgent(sessionId, {
        name,
        role: this.requiredString(gate.payload, "role"),
        focus: this.requiredString(gate.payload, "focus"),
        avatarKey:
          typeof gate.payload.avatarKey === "string"
            ? gate.payload.avatarKey
            : name.slice(0, 1).toUpperCase(),
      });
    } else if (gate.kind === "focus_change") {
      await updateAgentFocus(
        this.requiredString(gate.payload, "agentId"),
        this.requiredString(gate.payload, "focus")
      );
    } else if (gate.kind === "continue_limits") {
      const requested = gate.payload.additionalTurns;
      const additionalTurns =
        typeof requested === "number" && Number.isInteger(requested) && requested > 0
          ? requested
          : DEFAULT_MAX_TURNS;
      await increaseMaxTurns(sessionId, additionalTurns);
    } else if (gate.kind === "continue_cost") {
      const requested = gate.payload.additionalCostUsd;
      const additionalCostUsd =
        typeof requested === "number" && Number.isFinite(requested) && requested > 0
          ? requested
          : 5;
      await increaseHardCostLimit(sessionId, additionalCostUsd);
    }

    await clearPendingGate(sessionId);
    return this.setStatus(sessionId, "running");
  }

  async rejectGate(sessionId: string, gateId: string): Promise<Session> {
    const session = await this.requireSession(sessionId);
    if (!session.pendingGate || session.pendingGate.id !== gateId) {
      throw new Error(`Pending gate not found: ${gateId}`);
    }
    const gate = session.pendingGate;
    const wasCostGate = gate.kind === "continue_cost";
    if (gate.kind === "ask_user") {
      const fromAgentName =
        typeof gate.payload.fromAgentName === "string"
          ? gate.payload.fromAgentName
          : "Agent";
      await insertMessage({
        sessionId,
        fromAgentId: null,
        toAgentId: null,
        type: "system",
        body: `${fromAgentName}: Nutzer hat die Frage vorerst übersprungen — weiter ohne diese Klärung.`,
      });
    }
    await clearPendingGate(sessionId);
    return this.setStatus(sessionId, wasCostGate ? "paused" : "running");
  }

  private async runTick(sessionId: string): Promise<void> {
    let session = await this.requireSession(sessionId);
    if (session.pendingGate || session.status === "awaiting_approval") {
      return;
    }
    if (session.status !== "running") {
      return;
    }
    if (session.turnCount >= session.maxTurns) {
      await this.reachTurnLimit(session);
      return;
    }
    const costSummary = await sumSessionCost(sessionId);
    if (costSummary.usd >= session.hardCostUsd) {
      await this.reachCostLimit(session, costSummary.usd);
      return;
    }

    const agents = await listAgents(sessionId);
    if (agents.length === 0) {
      throw new Error(`Session has no agents: ${sessionId}`);
    }
    const agent = agents[session.turnCount % agents.length];
    await updateAgentStatus(agent.id, "speaking");

    try {
      const result = await this.provider.complete(
        buildContext(session, agent, agents, await listMessages(sessionId))
      );
      await recordCost({
        sessionId,
        turnIndex: session.turnCount,
        agentId: agent.id,
        usage: result.usage,
      });

      const output = parseAgentOutput(result.text);
      let discussionMessage = output.message;
      const isSuno = isSunoSongwritingSession(agents);
      const isApp = isAppSoftwareSession(agents);
      const isStructured = isSuno || isApp;
      const assemblerName = isSuno
        ? "Suno Prompt"
        : isApp
          ? APP_ASSEMBLER_NAME
          : null;

      let resultApplied = false;
      if (output.result !== null) {
        const revisionAnchor = session.revisionAnchorTurn;
        const mayWriteResult =
          !isStructured ||
          (isSuno &&
            canUpdateSunoResult(
              agent.name,
              session.turnCount,
              agents.length,
              revisionAnchor
            )) ||
          (isApp &&
            canUpdateAppResult(
              agent.name,
              session.turnCount,
              agents.length,
              revisionAnchor
            ));
        if (mayWriteResult) {
          session = await updateSessionResult(sessionId, output.result);
          resultApplied = true;
        }
      }

      let proposal =
        output.gate && isValidGateProposal(output.gate, agents)
          ? output.gate
          : null;

      if (!proposal && isStructured) {
        const recovered = extractFinishIntent(result.text);
        if (recovered) {
          proposal = recovered;
          if (!discussionMessage && recovered.message) {
            discussionMessage = recovered.message;
          }
        }
      }

      let finishBlockDetail: string | null = null;
      let blockedFinishSummary: string | null = null;
      if (proposal?.gate === "finish" && isStructured && assemblerName) {
        const revisionAnchor = session.revisionAnchorTurn;
        const finishCheck = evaluateStructuredFinish({
          agentName: agent.name,
          assemblerName,
          turnCount: session.turnCount,
          agentCount: agents.length,
          resultMarkdown: session.resultMarkdown,
          hasUnappliedResultBundle:
            output.result !== null && !resultApplied,
          isDecisionLogComplete: isSuno
            ? isDecisionLogComplete
            : isAppDecisionLogComplete,
          listMissingMarkers: isSuno
            ? listMissingSunoDecisionMarkers
            : listMissingAppDecisionMarkers,
          getPhase: (turnCount, agentCount) =>
            isSuno
              ? getSunoCreativePhase(turnCount, agentCount, revisionAnchor)
              : getAppCreativePhase(turnCount, agentCount, revisionAnchor),
          revisionAnchorTurn: revisionAnchor,
        });
        if (!finishCheck.allowed) {
          finishBlockDetail = finishCheck.detail;
          blockedFinishSummary = proposal.summary;
          proposal = null;
        }
      }

      if (proposal) {
        const payload = { ...proposal.payload };
        if (proposal.gate === "ask_user") {
          const question =
            typeof payload.question === "string" && payload.question.trim()
              ? payload.question.trim()
              : proposal.summary.trim();
          payload.question = question;
          payload.fromAgentId = agent.id;
          payload.fromAgentName = agent.name;
        }
        const gate: PendingGate = {
          id: randomUUID(),
          kind: proposal.gate,
          summary: proposal.summary,
          payload,
          createdAt: Date.now(),
        };
        session = await setPendingGate(sessionId, gate);
      }

      const timelineBody = finishBlockDetail
        ? [
            discussionMessage?.trim() ||
              blockedFinishSummary ||
              "Finish-Versuch.",
            "",
            `⚠️ ${finishBlockDetail}`,
          ].join("\n")
        : resolveTimelineBody({
            message: discussionMessage,
            gateSummary: proposal?.summary ?? null,
            resultApplied,
            rawText: looksLikeJsonBlob(result.text)
              ? discussionMessage ??
                "Beitrag (JSON) — siehe Ergebnis-Dokument oder Freigabe."
              : result.text,
          });
      await insertMessage({
        sessionId,
        fromAgentId: agent.id,
        toAgentId: null,
        type: resolveTimelineType(
          Boolean(proposal),
          resultApplied || Boolean(finishBlockDetail)
        ),
        body: timelineBody,
      });

      session = await incrementTurn(sessionId);
      const totalCost = (await sumSessionCost(sessionId)).usd;
      if (totalCost >= session.hardCostUsd) {
        session = await this.reachCostLimit(session, totalCost);
      } else if (
        session.status === "running" &&
        session.turnCount >= session.maxTurns
      ) {
        session = await this.reachTurnLimit(session);
      }
    } catch (error) {
      await updateAgentStatus(agent.id, "error");
      await updateSessionStatus(sessionId, "paused");
      throw error;
    } finally {
      const currentAgents = await listAgents(sessionId);
      const currentAgent = currentAgents.find((item) => item.id === agent.id);
      if (currentAgent?.status === "speaking") {
        await updateAgentStatus(agent.id, "waiting");
      }
    }
  }

  private async reachTurnLimit(session: Session): Promise<Session> {
    if (!session.pendingGate) {
      const gate: PendingGate = {
        id: randomUUID(),
        kind: "continue_limits",
        summary: `Über das Limit von ${session.maxTurns} Zügen hinaus fortfahren?`,
        payload: { additionalTurns: DEFAULT_MAX_TURNS },
        createdAt: Date.now(),
      };
      await setPendingGate(session.id, gate);
    }
    return this.setStatus(session.id, "limit_reached");
  }

  private async reachCostLimit(
    session: Session,
    totalCostUsd: number
  ): Promise<Session> {
    const gate: PendingGate = {
      id: randomUUID(),
      kind: "continue_cost",
      summary: `Kostenlimit von $${session.hardCostUsd.toFixed(2)} erreicht (aktuell $${totalCostUsd.toFixed(2)}). Limit um $5.00 erhöhen?`,
      payload: { additionalCostUsd: 5 },
      createdAt: Date.now(),
    };
    await setPendingGate(session.id, gate);
    return this.setStatus(session.id, "limit_reached");
  }

  private async requireSession(sessionId: string): Promise<Session> {
    const session = await getSession(sessionId);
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

  private async setStatus(
    sessionId: string,
    status: Session["status"]
  ): Promise<Session> {
    return updateSessionStatus(sessionId, status);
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
}
