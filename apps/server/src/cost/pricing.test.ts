import { describe, it, expect } from "vitest";
import { estimateCostUsd, loadDefaultPricing } from "./pricing";

describe("pricing", () => {
  it("prices known flash model", () => {
    loadDefaultPricing();
    const cost = estimateCostUsd({
      inputTokens: 1_000_000,
      outputTokens: 0,
      cachedTokens: 0,
      thinkingTokens: 0,
      modelVersion: "gemini-2.5-flash",
    });
    expect(cost).toBeCloseTo(0.3, 5);
  });

  it("returns null for unknown model", () => {
    loadDefaultPricing();
    expect(
      estimateCostUsd({
        inputTokens: 10,
        outputTokens: 10,
        cachedTokens: 0,
        thinkingTokens: 0,
        modelVersion: "totally-unknown-model",
      })
    ).toBeNull();
  });
});
