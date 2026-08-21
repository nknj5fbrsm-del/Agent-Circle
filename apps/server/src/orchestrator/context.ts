import type { Agent, Message, Session } from "@agent-circle/shared";
import type { AgentCompleteContext } from "../providers/types";

const RECENT_MESSAGE_LIMIT = 20;

export function buildContext(
  session: Session,
  agent: Agent,
  agents: Agent[],
  messages: Message[]
): AgentCompleteContext {
  const names = new Map(agents.map((item) => [item.id, item.name]));
  return {
    sessionGoal: session.goal,
    agentName: agent.name,
    agentRole: agent.role,
    agentFocus: agent.focus,
    topic: session.topic,
    agents: agents.map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      focus: item.focus,
    })),
    recentMessages: messages.slice(-RECENT_MESSAGE_LIMIT).map((message) => ({
      from: message.fromAgentId
        ? names.get(message.fromAgentId) ?? "Unknown agent"
        : "System",
      body: message.body,
      type: message.type,
    })),
  };
}
