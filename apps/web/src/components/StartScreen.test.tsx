// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { StartScreen } from "./StartScreen";

vi.mock("../api/client", () => ({
  api: {
    suggestTemplate: vi.fn(),
  },
}));

const templates = [
  {
    id: "songwriting",
    name: "Songwriting",
    agents: [
      { name: "Lyrik", role: "Lyriker:in", focus: "Texte", avatarKey: "L" },
    ],
  },
  {
    id: "project-plan",
    name: "Projektplan",
    agents: [
      { name: "Planer", role: "Planung", focus: "Meilensteine", avatarKey: "P" },
    ],
  },
];

describe("StartScreen", () => {
  afterEach(() => {
    cleanup();
  });

  it("suggests, edits and submits a team", async () => {
    vi.mocked(api.suggestTemplate).mockResolvedValue(templates[1]);
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(<StartScreen templates={templates} onStart={onStart} />);

    await user.type(screen.getByLabelText("Ziel"), "Eine Markteinführung planen");
    await user.click(screen.getByRole("button", { name: "Team vorschlagen" }));
    await user.clear(screen.getByLabelText("Name Agent 1"));
    await user.type(screen.getByLabelText("Name Agent 1"), "Strategin");
    await user.click(screen.getByRole("button", { name: "Session starten" }));

    expect(api.suggestTemplate).toHaveBeenCalledWith(
      "Eine Markteinführung planen",
      "project"
    );
    expect(onStart).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Eine Markteinführung planen",
        goal: "Eine Markteinführung planen",
        topic: "project",
        agents: [expect.objectContaining({ name: "Strategin" })],
      })
    );
  });

  it("loads team from template select", async () => {
    const user = userEvent.setup();
    render(<StartScreen templates={templates} onStart={vi.fn()} />);

    await user.selectOptions(screen.getByLabelText("Teamvorlage"), "songwriting");
    expect(screen.getByLabelText("Name Agent 1")).toHaveValue("Lyrik");
  });

  it("opens and deletes listed sessions", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onDelete = vi.fn();
    render(
      <StartScreen
        templates={templates}
        onStart={vi.fn()}
        onOpenSession={onOpen}
        onDeleteSession={onDelete}
        sessions={[
          {
            id: "s1",
            title: "Roman schreiben",
            goal: "Roman schreiben — vollständiges Ziel für die Session",
            topic: "project",
            status: "paused",
            maxTurns: 100,
            maxAgents: 4,
            softCostUsd: 1,
            hardCostUsd: 5,
            turnCount: 12,
            pendingGate: null,
            createdAt: 1,
            updatedAt: 2,
            resultMarkdown: "",
            revisionBrief: null,
            revisionAnchorTurn: null,
          },
        ]}
      />
    );

    expect(screen.getByRole("heading", { name: "Gespeicherte Sessions" })).toBeInTheDocument();
    expect(screen.getByText("Roman schreiben — vollständiges Ziel für die Session")).toBeInTheDocument();
    expect(screen.getByText(/12 \/ 100 Züge/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Öffnen" }));
    expect(onOpen).toHaveBeenCalledWith("s1");

    await user.click(screen.getByRole("button", { name: "Löschen" }));
    expect(onDelete).toHaveBeenCalledWith("s1");
  });
});
