// @vitest-environment jsdom
import type { Agent, Message } from "@agent-circle/shared";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ViewSwitch } from "./ViewSwitch";
import { DetailView } from "./views/DetailView";
import { GraphView } from "./views/GraphView";
import { ResultView } from "./views/ResultView";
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
  afterEach(() => {
    cleanup();
  });

  it("switches tabs and renders timeline content", async () => {
    const onChange = vi.fn();
    render(<ViewSwitch active="graph" onChange={onChange} />);

    await userEvent.click(screen.getByRole("tab", { name: "Verlauf" }));
    expect(onChange).toHaveBeenCalledWith("timeline");

    render(<TimelineView agents={agents} messages={messages} />);
    expect(screen.getByText("Mara")).toBeInTheDocument();
    expect(screen.getByText("Idee")).toBeInTheDocument();
    expect(screen.getByText(/Zielgruppe/)).toBeInTheDocument();
  });

  it("renders detail live feed newest first", () => {
    render(<DetailView agents={agents} messages={messages} />);
    expect(screen.getByText(/spricht/)).toBeInTheDocument();
    expect(screen.getAllByText("Mara").length).toBeGreaterThan(0);
    expect(screen.getByText(/Zielgruppe/)).toBeInTheDocument();
  });

  it("renders graph nodes, result export and empty state", async () => {
    render(<GraphView agents={agents} messages={messages} />);
    expect(screen.getByLabelText("Agenten-Graph")).toBeInTheDocument();
    expect(screen.getAllByText("M").length).toBeGreaterThan(0);

    render(<ResultView resultMarkdown="" />);
    expect(screen.getByText("Noch kein Ergebnis")).toBeInTheDocument();

    const markdown = "# Kapitel 1\nDie Bühne ist dunkel.";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<ResultView resultMarkdown={markdown} title="Musikdrama" />);
    expect(screen.getByText(/Die Bühne ist dunkel/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Kopieren" }));
    expect(writeText).toHaveBeenCalledWith(markdown);

    expect(screen.getByRole("button", { name: "Markdown laden" })).toBeInTheDocument();
  });
});
