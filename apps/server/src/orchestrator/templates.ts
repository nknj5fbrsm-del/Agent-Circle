import type { Topic } from "@agent-circle/shared";

export interface AgentDefinition {
  name: string;
  role: string;
  focus: string;
  avatarKey: string;
}

export interface TeamTemplate {
  id: "brainstorm-4" | "project-plan";
  name: string;
  agents: AgentDefinition[];
}

const templates: TeamTemplate[] = [
  {
    id: "brainstorm-4",
    name: "Brainstorming (4 Agenten)",
    agents: [
      { name: "Moderation", role: "Moderator:in", focus: "Ideenprozess leiten und Themen zusammenführen", avatarKey: "M" },
      { name: "Entdecker:in", role: "Ideengeber:in", focus: "Vielfältige und unkonventionelle Optionen entwickeln", avatarKey: "E" },
      { name: "Kritiker:in", role: "Konstruktive Kritik", focus: "Schwächen erkennen und Ideen schärfen", avatarKey: "K" },
      { name: "Konzeptbauer:in", role: "Konzeptentwicklung", focus: "Vielversprechende Ideen konkret ausarbeiten", avatarKey: "B" },
    ],
  },
  {
    id: "project-plan",
    name: "Projektplan",
    agents: [
      { name: "Planung", role: "Projektplaner:in", focus: "Meilensteine, Reihenfolge und Verantwortlichkeiten festlegen", avatarKey: "P" },
      { name: "Recherche", role: "Fachrecherche", focus: "Annahmen, Rahmenbedingungen und Belege sichtbar machen", avatarKey: "R" },
      { name: "Risikoanalyse", role: "Risikoanalyst:in", focus: "Abhängigkeiten, Risiken und Gegenmaßnahmen identifizieren", avatarKey: "K" },
      { name: "Qualitätsprüfung", role: "Reviewer:in", focus: "Vollständigkeit und praktische Umsetzbarkeit prüfen", avatarKey: "Q" },
    ],
  },
];

export function listTemplates(): TeamTemplate[] {
  return templates.map((template) => ({
    ...template,
    agents: template.agents.map((agent) => ({ ...agent })),
  }));
}

export function getTemplate(id: TeamTemplate["id"]): TeamTemplate {
  const template = listTemplates().find((item) => item.id === id);
  if (!template) {
    throw new Error(`Unknown template: ${id}`);
  }
  return template;
}

export function suggestTeam(goal: string, topic: Topic): TeamTemplate {
  const planningKeywords = /\b(plan|project|launch|roadmap|milestone|deliver)\b/i;
  const id =
    topic === "project" || planningKeywords.test(goal) || goal.length > 240
      ? "project-plan"
      : "brainstorm-4";
  return getTemplate(id);
}
