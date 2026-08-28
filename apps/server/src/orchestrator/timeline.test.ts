import { describe, expect, it } from "vitest";
import { resolveTimelineBody, resolveTimelineType } from "./timeline";

describe("timeline helpers", () => {
  it("prefers message over gate summary and result fallback", () => {
    expect(
      resolveTimelineBody({
        message: "Diskussion",
        gateSummary: "Abschluss",
        resultApplied: true,
        rawText: "raw",
      })
    ).toBe("Diskussion");
  });

  it("uses gate summary when message is missing", () => {
    expect(
      resolveTimelineBody({
        message: null,
        gateSummary: "Session abschließen?",
        resultApplied: false,
        rawText: "{}",
      })
    ).toBe("Session abschließen?");
  });

  it("falls back to raw text for plain discussion", () => {
    expect(
      resolveTimelineBody({
        message: null,
        gateSummary: null,
        resultApplied: false,
        rawText: "Hallo Team, was haltet ihr von 72 BPM?",
      })
    ).toBe("Hallo Team, was haltet ihr von 72 BPM?");
  });

  it("marks gates and result updates as decisions", () => {
    expect(resolveTimelineType(true, false)).toBe("decision");
    expect(resolveTimelineType(false, true)).toBe("decision");
    expect(resolveTimelineType(false, false)).toBe("idea");
  });
});
