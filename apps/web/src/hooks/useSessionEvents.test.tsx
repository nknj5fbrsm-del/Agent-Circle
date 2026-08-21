// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSessionEvents } from "./useSessionEvents";

class FakeEventSource {
  static instance: FakeEventSource;
  listeners = new Map<string, (event: MessageEvent) => void>();
  close = vi.fn();

  constructor(readonly url: string) {
    FakeEventSource.instance = this;
  }

  addEventListener(type: string, listener: EventListener) {
    this.listeners.set(type, listener as (event: MessageEvent) => void);
  }

  emit(type: string, payload: unknown) {
    this.listeners.get(type)?.(
      new MessageEvent(type, { data: JSON.stringify({ type, payload }) })
    );
  }
}

describe("useSessionEvents", () => {
  it("connects to the session stream and forwards typed events", () => {
    vi.stubGlobal("EventSource", FakeEventSource);
    const onEvent = vi.fn();
    const { unmount } = renderHook(() => useSessionEvents("session-1", onEvent));

    expect(FakeEventSource.instance.url).toBe("/api/sessions/session-1/events");
    act(() => FakeEventSource.instance.emit("session_updated", { status: "running" }));
    expect(onEvent).toHaveBeenCalledWith({
      type: "session_updated",
      payload: { status: "running" },
    });

    unmount();
    expect(FakeEventSource.instance.close).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
