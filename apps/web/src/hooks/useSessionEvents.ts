import type { SessionEvent } from "@agent-circle/shared";
import { useEffect, useRef } from "react";
import { withAccessToken } from "../auth";

const eventTypes: SessionEvent["type"][] = [
  "session_updated",
  "agent_updated",
  "message_created",
  "cost_updated",
  "gate_pending",
  "error",
];

export function useSessionEvents(
  sessionId: string | null,
  onEvent: (event: SessionEvent) => void
) {
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!sessionId) return;
    const source = new EventSource(withAccessToken(`/api/sessions/${sessionId}/events`));
    const handleEvent = (raw: Event) => {
      try {
        handlerRef.current(JSON.parse((raw as MessageEvent<string>).data) as SessionEvent);
      } catch {
        handlerRef.current({
          type: "error",
          payload: "Ungültiges Server-Ereignis",
        });
      }
    };
    eventTypes.forEach((type) => source.addEventListener(type, handleEvent));
    return () => source.close();
  }, [sessionId]);
}
