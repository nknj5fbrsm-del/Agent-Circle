import { describe, expect, it, vi } from "vitest";
import {
  applyTeamSuggestion,
  buildTeamSuggestPrompt,
  suggestTeamWithLlm,
} from "./suggest-team";
import { getTemplate } from "./templates";

describe("suggest-team", () => {
  it("builds a prompt with catalog and goal", () => {
    const prompt = buildTeamSuggestPrompt("Pendler-App mit klarer UX", "project");
    expect(prompt).toContain("Pendler-App mit klarer UX");
    expect(prompt).toContain("app-software");
    expect(prompt).toContain("Spec-Monteur");
    expect(prompt).toContain("templateId");
  });

  it("applies sharpened focuses without renaming agents", () => {
    const fallback = getTemplate("app-software");
    const result = applyTeamSuggestion(
      {
        templateId: "app-software",
        agents: [
          { name: "Produkt", focus: "Pendler-Kernjob in 3 Schritten" },
          { name: "Unbekannt", focus: "Ignorieren" },
        ],
      },
      fallback
    );

    expect(result.agents.map((agent) => agent.name)).toEqual(
      fallback.agents.map((agent) => agent.name)
    );
    expect(result.agents[0].focus).toBe("Pendler-Kernjob in 3 Schritten");
    expect(result.agents[1].focus).toBe(fallback.agents[1].focus);
  });

  it("falls back when LLM returns invalid JSON", async () => {
    const client = {
      completeText: vi.fn(async () => "kein json"),
    };
    const result = await suggestTeamWithLlm("Neue App-Idee", "brainstorm", client);
    expect(result.id).toBe("app-software");
    expect(client.completeText).toHaveBeenCalledOnce();
  });

  it("uses LLM template selection when valid", async () => {
    const client = {
      completeText: vi.fn(async () =>
        JSON.stringify({
          templateId: "decision",
          agents: [
            { name: "Analyse", focus: "A vs B für den Markteintritt" },
            { name: "Gegenstimme", focus: "Risiken der Optionen" },
            { name: "Stakeholder", focus: "Stakeholder-Wirkung" },
            { name: "Synthese", focus: "Klare Empfehlung formulieren" },
          ],
        })
      ),
    };
    const result = await suggestTeamWithLlm(
      "Option A oder B entscheiden",
      "brainstorm",
      client
    );
    expect(result.id).toBe("decision");
    expect(result.agents[0].focus).toContain("Markteintritt");
  });

  it("skips LLM when client is null", async () => {
    const result = await suggestTeamWithLlm("EP mit Hook", "brainstorm", null);
    expect(result.id).toBe("songwriting");
  });
});
