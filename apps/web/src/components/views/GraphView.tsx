import type { Agent, Message } from "@agent-circle/shared";
import { useMemo } from "react";

interface GraphViewProps {
  agents: Agent[];
  messages: Message[];
}

interface NodePosition {
  x: number;
  y: number;
}

const SIZE = 420;
const CENTER = SIZE / 2;
const RADIUS = 150;

function nodePositions(agents: Agent[]): Map<string, NodePosition> {
  const positions = new Map<string, NodePosition>();
  const count = agents.length;
  agents.forEach((agent, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    positions.set(agent.id, {
      x: CENTER + Math.cos(angle) * RADIUS,
      y: CENTER + Math.sin(angle) * RADIUS,
    });
  });
  return positions;
}

export function GraphView({ agents, messages }: GraphViewProps) {
  const positions = useMemo(() => nodePositions(agents), [agents]);
  const recent = messages.slice(-24);
  const speakingId = agents.find((agent) => agent.status === "speaking")?.id ?? null;

  return (
    <div className="graph-view">
      <svg
        className="graph-canvas"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label="Agenten-Graph"
      >
        <circle className="graph-center" cx={CENTER} cy={CENTER} r={18} />
        {recent.map((message) => {
          if (!message.fromAgentId) return null;
          const from = positions.get(message.fromAgentId);
          if (!from) return null;
          const to = message.toAgentId
            ? positions.get(message.toAgentId)
            : { x: CENTER, y: CENTER };
          if (!to) return null;
          return (
            <line
              key={`edge-${message.id}`}
              className={`graph-edge type-${message.type}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
            />
          );
        })}
        {agents.map((agent) => {
          const pos = positions.get(agent.id);
          if (!pos) return null;
          const speaking = agent.id === speakingId;
          return (
            <g key={agent.id} className={`graph-node ${speaking ? "is-speaking" : ""}`}>
              <circle
                className="graph-node-ring"
                cx={pos.x}
                cy={pos.y}
                r={speaking ? 30 : 24}
              />
              <circle className="graph-node-fill" cx={pos.x} cy={pos.y} r={speaking ? 22 : 18} />
              <text x={pos.x} y={pos.y + 5} textAnchor="middle">
                {agent.avatarKey || agent.name.charAt(0)}
              </text>
              <text className="graph-node-label" x={pos.x} y={pos.y + (speaking ? 44 : 38)} textAnchor="middle">
                {agent.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
