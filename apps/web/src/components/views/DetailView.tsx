import { useState } from "react";
import type { Agent, Message } from "@agent-circle/shared";
import { formatMessageTime, messageTypeLabels } from "./messageLabels";

interface DetailViewProps {
  agents: Agent[];
  messages: Message[];
}

const FEED_LIMIT = 32;
const COLLAPSE_LIMIT = 420;

function CollapsibleBody({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const trimmed = text.trim();
  const needsCollapse = trimmed.length > COLLAPSE_LIMIT;

  if (!needsCollapse || expanded) {
    return (
      <>
        <p className="detail-feed-body">{trimmed}</p>
        {needsCollapse && (
          <button
            type="button"
            className="detail-feed-toggle"
            onClick={() => setExpanded(false)}
          >
            Weniger
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <p className="detail-feed-body">{`${trimmed.slice(0, COLLAPSE_LIMIT - 1).trimEnd()}…`}</p>
      <button
        type="button"
        className="detail-feed-toggle"
        onClick={() => setExpanded(true)}
      >
        Mehr anzeigen
      </button>
    </>
  );
}

export function DetailView({ agents, messages }: DetailViewProps) {
  const agentById = new Map(agents.map((agent) => [agent.id, agent]));
  const speaking = agents.find((agent) => agent.status === "speaking") ?? null;
  const feed = [...messages].slice(-FEED_LIMIT).reverse();

  return (
    <div className="detail-view">
      <header className="detail-now">
        <span className="eyebrow">Live</span>
        {speaking ? (
          <p>
            <strong>{speaking.name}</strong>
            <span> spricht · {speaking.role}</span>
          </p>
        ) : (
          <p>
            <strong>Kein Agent aktiv</strong>
            <span> · Team wartet oder Session pausiert</span>
          </p>
        )}
      </header>

      {feed.length === 0 ? (
        <div className="view-empty detail-empty">
          <strong>Noch keine Aktivität</strong>
          <p>Beiträge der Agenten erscheinen hier als kompakter Live-Feed.</p>
        </div>
      ) : (
        <ol className="detail-feed">
          {feed.map((message) => {
            const from = message.fromAgentId
              ? agentById.get(message.fromAgentId)
              : null;
            return (
              <li key={message.id} className="detail-feed-item">
                <div className="detail-feed-meta">
                  <strong>
                    {message.type === "user"
                      ? "Nutzer"
                      : from?.name ?? "System"}
                  </strong>
                  <span className={`message-type type-${message.type}`}>
                    {messageTypeLabels[message.type]}
                  </span>
                  <time>{formatMessageTime(message.createdAt)}</time>
                </div>
                <CollapsibleBody text={message.body} />
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
