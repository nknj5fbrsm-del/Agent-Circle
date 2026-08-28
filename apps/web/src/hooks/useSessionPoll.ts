import { useEffect, useRef } from "react";
import type { Agent, Message, Session } from "@agent-circle/shared";
import { authHeaders, withAccessToken } from "../auth";
import type { SessionCostSummary } from "../api/client";

export interface SessionPollPayload {
  session: Session;
  agents: Agent[];
  messages: Message[];
  cost: SessionCostSummary;
}

interface UseSessionPollOptions {
  enabled?: boolean;
  intervalMs?: number;
}

export function useSessionPoll(
  sessionId: string | null,
  onUpdate: (payload: SessionPollPayload) => void,
  options: UseSessionPollOptions = {}
) {
  const handlerRef = useRef(onUpdate);
  handlerRef.current = onUpdate;
  const messageAfterRef = useRef(0);
  const lastUpdatedAtRef = useRef(0);
  const nudgeCounterRef = useRef(0);

  useEffect(() => {
    if (!sessionId || options.enabled === false) return;

    let active = true;
    const intervalMs = options.intervalMs ?? 1500;

    const poll = async () => {
      try {
        const url = withAccessToken(
          `/api/sessions/${sessionId}/poll?messageAfter=${messageAfterRef.current}`
        );
        const response = await fetch(url, { headers: authHeaders() });
        if (!response.ok || !active) return;

        const payload = (await response.json()) as SessionPollPayload;
        if (!active) return;

        if (payload.messages.length > 0) {
          messageAfterRef.current = Math.max(
            messageAfterRef.current,
            ...payload.messages.map((message) => message.createdAt)
          );
        }

        handlerRef.current(payload);

        const running =
          payload.session.status === "running" && !payload.session.pendingGate;
        if (running) {
          const stale =
            payload.session.updatedAt === lastUpdatedAtRef.current;
          lastUpdatedAtRef.current = payload.session.updatedAt;
          nudgeCounterRef.current += 1;
          if (stale || nudgeCounterRef.current % 3 === 0) {
            void fetch(withAccessToken(`/api/sessions/${sessionId}/tick`), {
              method: "POST",
              headers: authHeaders(),
            });
          }
        } else {
          lastUpdatedAtRef.current = payload.session.updatedAt;
        }
      } catch {
        // ignore transient poll errors
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), intervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
      messageAfterRef.current = 0;
      lastUpdatedAtRef.current = 0;
      nudgeCounterRef.current = 0;
    };
  }, [sessionId, options.enabled, options.intervalMs]);
}
