import { describe, expect, it } from "vitest";
import { suggestTeam } from "./templates";

describe("suggestTeam", () => {
  it("suggests the project template for project work", () => {
    expect(suggestTeam("Ship the MVP", "project").id).toBe("project-plan");
  });

  it("suggests the brainstorm template for open ideation", () => {
    expect(suggestTeam("Explore playful product names", "brainstorm").id).toBe(
      "brainstorm-4"
    );
  });
});
