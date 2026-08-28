// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSessionPoll } from "./useSessionPoll";

describe("useSessionPoll", () => {
  it("polls the session endpoint and forwards updates", async () => {
    const payload = {
      session: { id: "session-1", status: "running", updatedAt: 1 },
      agents: [],
      messages: [],
      cost: { usd: 0, unknown: false, tokens: { input: 0, output: 0, cached: 0, thinking: 0 } },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }))
    );
    const onUpdate = vi.fn();
    const { unmount } = renderHook(() => useSessionPoll("session-1", onUpdate));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(fetch).toHaveBeenCalled();
    expect(onUpdate).toHaveBeenCalledWith(payload);

    unmount();
    vi.unstubAllGlobals();
  });
});
