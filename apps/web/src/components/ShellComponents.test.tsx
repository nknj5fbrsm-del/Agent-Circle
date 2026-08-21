// @vitest-environment jsdom
import type { Agent, PendingGate } from "@agent-circle/shared";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalDock } from "./ApprovalDock";
import { CostBar } from "./CostBar";
import { Sidebar } from "./Sidebar";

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

describe("shell components", () => {
  it("shows agent state, cost and turn limits", () => {
    render(
      <>
        <Sidebar agents={agents} />
        <CostBar
          costUsd={null}
          tokens={{ input: 1200, output: 300 }}
          softCostUsd={1}
          hardCostUsd={5}
          turnCount={3}
          maxTurns={12}
          status="running"
          onPause={vi.fn()}
          onStop={vi.fn()}
        />
      </>
    );

    expect(screen.getAllByText("spricht")).toHaveLength(2);
    expect(screen.getAllByText("wartet")).toHaveLength(2);
    expect(screen.getByText("Kosten unbekannt")).toBeInTheDocument();
    expect(screen.getByText("Input 1.200 · Output 300")).toBeInTheDocument();
    expect(screen.getByText("Warnung $1.00 · Stopp $5.00")).toBeInTheDocument();
    expect(screen.getByText("3 / 12 Züge")).toBeInTheDocument();
  });

  it("submits a gate decision", async () => {
    const gate: PendingGate = {
      id: "g1",
      kind: "finish",
      summary: "Ergebnis jetzt abschließen?",
      payload: {},
      createdAt: Date.now(),
    };
    const onDecision = vi.fn();
    render(<ApprovalDock gate={gate} onDecision={onDecision} />);

    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onDecision).toHaveBeenCalledWith("approve");
  });
});
