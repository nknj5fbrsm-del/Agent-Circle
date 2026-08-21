// @vitest-environment jsdom
import type { Agent, Message } from "@agent-circle/shared";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ViewSwitch } from "./ViewSwitch";
import { GraphView } from "./views/GraphView";
import { KanbanView } from "./views/KanbanView";
import { TimelineView } from "./views/TimelineView";

const agents: Agent[] = [
  {
    id: "a1",
    sessionId: "s1",
    name: "Mara",
    role: "Moderatorin",
    focus: "Synthese",
    avatarKey: "M",
    status: "speaking",
    sortOrder: 0,
  },
  {
    id: "a2",
    sessionId: "s1",
    name: "Levi",
    role: "Kritiker",
    focus: "Risiken",
    avatarKey: "L",
    status: "waiting",
    sortOrder: 1,
  },
];

const messages: Message[] = [
  {
    id: "m1",
    sessionId: "s1",
    fromAgentId: "a1",
    toAgentId: "a2",
    type: "idea",
    body: "Wir starten mit einer klaren Zielgruppe.",
    createdAt: Date.now(),
  },
];

describe("session views", () => {
  it("switches tabs and renders timeline content", async () => {
    const onChange = vi.fn();
    render(<ViewSwitch active="graph" onChange={onChange} />);

    await userEvent.click(screen.getByRole("tab", { name: "Timeline" }));
    expect(onChange).toHaveBeenCalledWith("timeline");

    render(<TimelineView agents={agents} messages={messages} />);
    expect(screen.getByText("Mara")).toBeInTheDocument();
    expect(screen.getByText("Idee")).toBeInTheDocument();
    expect(screen.getByText(/Zielgruppe/)).toBeInTheDocument();
  });

  it("renders graph nodes and kanban stub", () => {
    render(<GraphView agents={agents} messages={messages} />);
    expect(screen.getByLabelText("Agenten-Graph")).toBeInTheDocument();
    expect(screen.getAllByText("M").length).toBeGreaterThan(0);

    render(<KanbanView />);
    expect(screen.getByText("Demnächst")).toBeInTheDocument();
  });
});
