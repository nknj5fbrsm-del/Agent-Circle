import type { Agent, PendingGate } from "@agent-circle/shared";

interface SidebarProps {
  agents: Agent[];
  gate?: PendingGate | null;
}

const statusCopy = {
  speaking: "spricht",
  waiting: "wartet",
  error: "Fehler",
  gate: "Freigabe",
} as const;

export function Sidebar({ agents, gate }: SidebarProps) {
  const gateAgentId = typeof gate?.payload.agentId === "string" ? gate.payload.agentId : null;

  return (
    <aside className="sidebar">
      <div className="brand-mark">
        <span className="brand-glyph">AC</span>
        <div><strong>Agent</strong><span>Circle</span></div>
      </div>
      <div className="sidebar-label">Aktives Team</div>
      <div className="agent-stack">
        {agents.map((agent) => {
          const status = gateAgentId === agent.id ? "gate" : agent.status;
          return (
            <article className={`agent-card is-${status}`} key={agent.id}>
              <div className={`avatar-ring status-${status}`}>
                <span>{agent.avatarKey || agent.name.charAt(0)}</span>
              </div>
              <div className="agent-meta">
                <strong>{agent.name}</strong>
                <span>{agent.role}</span>
                <small>{statusCopy[status]}</small>
              </div>
            </article>
          );
        })}
      </div>
      <div className="status-legend">
        <span><i className="dot speaking" />spricht</span>
        <span><i className="dot waiting" />wartet</span>
        <span><i className="dot error" />Fehler</span>
        <span><i className="dot gate" />Freigabe</span>
      </div>
    </aside>
  );
}
