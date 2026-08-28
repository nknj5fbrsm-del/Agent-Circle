// @vitest-environment jsdom
import type { Agent, PendingGate } from "@agent-circle/shared";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  afterEach(() => {
    cleanup();
  });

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
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Übersicht" })).toBeInTheDocument();
  });

  it("shows Übersicht when finished", async () => {
    const onNewSession = vi.fn();
    render(
      <CostBar
        costUsd={0.5}
        tokens={{ input: 100, output: 50 }}
        softCostUsd={1}
        hardCostUsd={5}
        turnCount={12}
        maxTurns={12}
        status="done"
        onPause={vi.fn()}
        onStop={vi.fn()}
        onNewSession={onNewSession}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: "Übersicht" }));
    expect(onNewSession).toHaveBeenCalled();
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

  it("submits a user answer for ask_user gates", async () => {
    const gate: PendingGate = {
      id: "g2",
      kind: "ask_user",
      summary: "Zielgruppe",
      payload: {
        question: "Wer ist die Zielgruppe?",
        fromAgentName: "Moderation",
      },
      createdAt: Date.now(),
    };
    const onDecision = vi.fn();
    render(<ApprovalDock gate={gate} onDecision={onDecision} />);

    expect(screen.getByText("Wer ist die Zielgruppe?")).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText("Antwort an das Team"),
      "Berufspendler"
    );
    await userEvent.click(screen.getByRole("button", { name: "Antworten" }));
    expect(onDecision).toHaveBeenCalledWith("approve", "Berufspendler");
  });
});
