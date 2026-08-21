// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StartScreen } from "./StartScreen";

const templates = [
  {
    id: "project-plan",
    name: "Projektplan",
    agents: [
      { name: "Planer", role: "Planung", focus: "Meilensteine", avatarKey: "P" },
    ],
  },
];

describe("StartScreen", () => {
  it("suggests, edits and submits a team", async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(<StartScreen templates={templates} onStart={onStart} />);

    await user.type(screen.getByLabelText("Ziel"), "Eine Markteinführung planen");
    await user.click(screen.getByRole("button", { name: "Team vorschlagen" }));
    await user.clear(screen.getByLabelText("Name Agent 1"));
    await user.type(screen.getByLabelText("Name Agent 1"), "Strategin");
    await user.click(screen.getByRole("button", { name: "Session starten" }));

    expect(onStart).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Eine Markteinführung planen",
        goal: "Eine Markteinführung planen",
        topic: "project",
        maxTurns: 100,
        maxAgents: 8,
        softCostUsd: 1,
        hardCostUsd: 5,
        agents: [expect.objectContaining({ name: "Strategin" })],
      })
    );
  });
});
