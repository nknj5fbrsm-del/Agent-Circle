import { describe, expect, it } from "vitest";
import { isAccessAuthEnabled } from "./auth";

describe("access auth", () => {
  it("is disabled without ACCESS_TOKEN", () => {
    const previous = process.env.ACCESS_TOKEN;
    delete process.env.ACCESS_TOKEN;
    expect(isAccessAuthEnabled()).toBe(false);
    process.env.ACCESS_TOKEN = previous;
  });

  it("is enabled with ACCESS_TOKEN", () => {
    const previous = process.env.ACCESS_TOKEN;
    process.env.ACCESS_TOKEN = "secret";
    expect(isAccessAuthEnabled()).toBe(true);
    process.env.ACCESS_TOKEN = previous;
  });
});
