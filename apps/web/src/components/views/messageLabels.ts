import type { MessageType } from "@agent-circle/shared";

export const messageTypeLabels: Record<MessageType, string> = {
  idea: "Idee",
  critique: "Kritik",
  question: "Frage",
  decision: "Entscheidung",
  system: "System",
  user: "Nutzer",
};

export function formatMessageTime(createdAt: number): string {
  return new Date(createdAt).toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
