// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

class FakeEventSource {
  close = vi.fn();
  addEventListener = vi.fn();
  constructor(readonly url: string) {}
}

describe("App session reload", () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("restores an awaiting approval session from localStorage", async () => {
    localStorage.setItem("agent-circle.session-id", "session-1");
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input);
        const body =
          path === "/api/health"
            ? { ok: true, auth: false }
            : path === "/api/templates"
            ? []
            : path === "/api/sessions/session-1"
              ? {
                  session: {
                    id: "session-1",
                    title: "Geladene Session",
                    goal: "Reload prüfen",
                    topic: "project",
                    status: "awaiting_approval",
                    maxTurns: 12,
                    maxAgents: 4,
                    softCostUsd: 1,
                    hardCostUsd: 5,
                    turnCount: 2,
                    pendingGate: {
                      id: "gate-1",
                      kind: "finish",
                      summary: "Ergebnis abschließen?",
                      payload: {},
                      createdAt: 1,
                    },
                    createdAt: 1,
                    updatedAt: 2,
                    resultMarkdown: "",
                    revisionBrief: null,
                    revisionAnchorTurn: null,
                  },
                  agents: [],
                }
              : path.endsWith("/cost")
                ? {
                    usd: 0,
                    unknown: false,
                    tokens: { input: 0, output: 0, cached: 0, thinking: 0 },
                  }
                : [];
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      })
    );

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Geladene Session" })).toBeInTheDocument();
    expect(screen.getByText("Ergebnis abschließen?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "OK" })).toBeInTheDocument();
  });
});
