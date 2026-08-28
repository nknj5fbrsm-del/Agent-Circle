import { describe, expect, it } from "vitest";
import { getTemplate, listTemplates, suggestTeam } from "./templates";

describe("templates", () => {
  it("lists songwriting first", () => {
    const templates = listTemplates();
    expect(templates).toHaveLength(8);
    expect(templates[0]).toMatchObject({ id: "songwriting" });
  });

  it("songwriting team includes Suno Prompt agent", () => {
    const songwriting = getTemplate("songwriting");
    expect(songwriting.agents.map((agent) => agent.name)).toEqual([
      "Lyrik",
      "Regie",
      "Melodie",
      "Produzent:in",
      "Suno Prompt",
    ]);
  });

  it("app-software team includes user perspective and Spec-Monteur", () => {
    const app = getTemplate("app-software");
    expect(app.agents.map((agent) => agent.name)).toEqual([
      "Produkt",
      "Nutzer:in",
      "UX",
      "Technik",
      "Spec-Monteur",
    ]);
  });

  it("suggests songwriting for music goals and brainstorm default", () => {
    expect(suggestTeam("EP mit 8 Tracks und starkem Hook", "brainstorm").id).toBe(
      "songwriting"
    );
    expect(suggestTeam("Neue App-Idee", "brainstorm").id).toBe("app-software");
    expect(suggestTeam("Ideen für ein Kinderbuch sammeln", "brainstorm").id).toBe(
      "brainstorm-4"
    );
    expect(suggestTeam("Ship the quarterly roadmap", "project").id).toBe("project-plan");
    expect(suggestTeam("Roman über ein Musikdrama schreiben", "project").id).toBe(
      "roman-drehbuch"
    );
    expect(suggestTeam("Arpeggiator Plugin entwerfen", "project").id).toBe(
      "app-software"
    );
    expect(suggestTeam("Option A oder B entscheiden", "brainstorm").id).toBe(
      "decision"
    );
    expect(suggestTeam("Deep Dive zu Multi-Agent-Systemen", "brainstorm").id).toBe(
      "deep-dive"
    );
    expect(suggestTeam("Launch in DACH planen", "project").id).toBe("launch");
  });

  it("ships German template names, roles and focus descriptions", () => {
    const templates = [getTemplate("songwriting"), getTemplate("project-plan")];
    expect(templates.map((template) => template.name)).toEqual([
      "Songwriting",
      "Projektplan",
    ]);
    expect(JSON.stringify(templates)).not.toMatch(
      /Facilitator|Explorer|Builder|Project planner|Guide ideation|Create milestones/
    );
  });
});
