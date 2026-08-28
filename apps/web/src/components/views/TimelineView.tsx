import type { Agent, Message } from "@agent-circle/shared";
import { formatMessageTime, messageTypeLabels } from "./messageLabels";

interface TimelineViewProps {
  agents: Agent[];
  messages: Message[];
}

export function TimelineView({ agents, messages }: TimelineViewProps) {
  const agentById = new Map(agents.map((agent) => [agent.id, agent]));

  if (messages.length === 0) {
    return (
      <div className="view-empty">
        <strong>Noch keine Nachrichten</strong>
        <p>Sobald Agenten sprechen, erscheint hier die Timeline.</p>
      </div>
    );
  }

  return (
    <ol className="timeline-list">
      {messages.map((message) => {
        const from = message.fromAgentId ? agentById.get(message.fromAgentId) : null;
        const to = message.toAgentId ? agentById.get(message.toAgentId) : null;
        const label =
          message.type === "user"
            ? "Nutzer"
            : from?.name ?? "System";
        const avatar = message.type === "user" ? "Du" : from?.avatarKey ?? "S";

        return (
          <li className="timeline-item" key={message.id}>
            <div className={`timeline-avatar ${from?.status === "speaking" ? "is-speaking" : ""}`}>
              <span>{avatar}</span>
            </div>
            <div className="timeline-body">
              <header>
                <strong>{label}</strong>
                <span className={`message-type type-${message.type}`}>
                  {messageTypeLabels[message.type]}
                </span>
                <time>{formatMessageTime(message.createdAt)}</time>
              </header>
              {to && (
                <small className="timeline-target">an {to.name}</small>
              )}
              <p>{message.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
