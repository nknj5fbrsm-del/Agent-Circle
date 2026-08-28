import { describe, expect, it } from "vitest";
import {
  extractResultMarkdown,
  parseJsonObject,
} from "./json-parse";

describe("json-parse", () => {
  it("parses fenced json", () => {
    const text = '```json\n{"message":"hi","result":"# Spec"}\n```';
    expect(parseJsonObject(text)).toEqual({
      message: "hi",
      result: "# Spec",
    });
  });

  it("recovers result markdown from broken json", () => {
    const broken = `\`\`\`json
{
  "message": "Update",
  "result": "# App\\n\\n## Entscheidungen\\n\\n- **Nutzerproblem:** Test problem\\n"
`;
    expect(extractResultMarkdown(broken)).toContain("## Entscheidungen");
    expect(extractResultMarkdown(broken)).toContain("Test problem");
  });
});
