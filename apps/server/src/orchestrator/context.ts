import type { Agent, Message, Session } from "@agent-circle/shared";
import type { AgentCompleteContext, ResultFormat } from "../providers/types";
import {
  getAppCreativePhase,
  getAppTurnType,
  isAppSoftwareSession,
} from "./app-software-process";
import {
  getSunoCreativePhase,
  getSunoTurnType,
  isSunoSongwritingSession,
} from "./suno-prompt";

const RECENT_MESSAGE_LIMIT = 12;

export function resolveResultFormat(
  agents: Array<{ name: string }>
): ResultFormat {
  if (isSunoSongwritingSession(agents)) return "suno";
  if (isAppSoftwareSession(agents)) return "app";
  return "default";
}

export function buildContext(
  session: Session,
  agent: Agent,
  agents: Agent[],
  messages: Message[]
): AgentCompleteContext {
  const names = new Map(agents.map((item) => [item.id, item.name]));
  const resultFormat = resolveResultFormat(agents);
  const revisionAnchor = session.revisionAnchorTurn;
  const creativeTurnType =
    resultFormat === "suno"
      ? getSunoTurnType(
          session.turnCount,
          agents.length,
          agent.name,
          revisionAnchor
        )
      : resultFormat === "app"
        ? getAppTurnType(
            session.turnCount,
            agents.length,
            agent.name,
            revisionAnchor
          )
        : undefined;
  const creativePhase =
    resultFormat === "suno"
      ? getSunoCreativePhase(session.turnCount, agents.length, revisionAnchor)
      : resultFormat === "app"
        ? getAppCreativePhase(session.turnCount, agents.length, revisionAnchor)
        : undefined;

  return {
    sessionGoal: session.goal,
    agentName: agent.name,
    agentRole: agent.role,
    agentFocus: agent.focus,
    topic: session.topic,
    resultFormat,
    turnCount: session.turnCount,
    agentCount: agents.length,
    creativeTurnType,
    creativePhase,
    sunoTurnType: creativeTurnType,
    sunoCreativePhase: creativePhase,
    revisionBrief: session.revisionBrief,
    revisionAnchorTurn: revisionAnchor,
    currentResult: session.resultMarkdown,
    agents: agents.map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      focus: item.focus,
    })),
    recentMessages: messages.slice(-RECENT_MESSAGE_LIMIT).map((message) => ({
      from: message.fromAgentId
        ? names.get(message.fromAgentId) ?? "Unknown agent"
        : message.type === "user"
          ? "Nutzer"
          : "System",
      body: message.body,
      type: message.type,
    })),
  };
}
