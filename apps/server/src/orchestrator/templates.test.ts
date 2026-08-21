import { describe, expect, it } from "vitest";
import { getTemplate, suggestTeam } from "./templates";

describe("suggestTeam", () => {
  it("suggests the project template for project work", () => {
    expect(suggestTeam("Ship the MVP", "project").id).toBe("project-plan");
  });

  it("suggests the brainstorm template for open ideation", () => {
    expect(suggestTeam("Explore playful product names", "brainstorm").id).toBe(
      "brainstorm-4"
    );
  });

  it("ships German template names, roles and focus descriptions", () => {
    const templates = [getTemplate("brainstorm-4"), getTemplate("project-plan")];
    expect(templates.map((template) => template.name)).toEqual([
      "Brainstorming (4 Agenten)",
      "Projektplan",
    ]);
    expect(JSON.stringify(templates)).not.toMatch(
      /Facilitator|Explorer|Builder|Project planner|Guide ideation|Create milestones/
    );
  });
});
