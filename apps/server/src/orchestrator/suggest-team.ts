import type { Topic } from "@agent-circle/shared";
import { parseJsonObject } from "./json-parse";
import {
  getTemplate,
  listTemplates,
  suggestTeam,
  type TeamTemplate,
  type TeamTemplateId,
} from "./templates";

export interface TeamSuggestTextClient {
  completeText(prompt: string): Promise<string>;
}

const TEMPLATE_IDS = new Set(
  listTemplates().map((template) => template.id)
);

export function buildTeamSuggestPrompt(goal: string, topic: Topic): string {
  const catalog = listTemplates()
    .map((template) => {
      const agents = template.agents
        .map(
          (agent) =>
            `- ${agent.name} | role: ${agent.role} | defaultFocus: ${agent.focus}`
        )
        .join("\n");
      return `## ${template.id} — ${template.name}\n${agents}`;
    })
    .join("\n\n");

  return [
    "Du wählst das passende Agenten-Team für Agent Circle.",
    `Themenfeld: ${topic === "project" ? "Projekt/Aufgabe" : "Brainstorming"}.`,
    `Nutzerziel:\n${goal.trim()}`,
    "",
    "Regeln:",
    "1) Wähle genau eine templateId aus dem Katalog.",
    "2) Behalte alle Agenten-Namen unverändert (exakt wie im Template).",
    "3) Schärfe nur den focus jedes Agenten auf das konkrete Ziel (1–2 Sätze, Deutsch).",
    "4) Ändere keine Rollen und erfinde keine neuen Agenten.",
    "5) Bei Songwriting/Suno oder App/Software das passende Spezial-Template wählen, wenn das Ziel passt.",
    "",
    "Katalog:",
    catalog,
    "",
    "Antworte NUR mit einem JSON-Objekt:",
    '{"templateId":"<id>","agents":[{"name":"<exakter Name>","focus":"<geschärfter Fokus>"}]}',
  ].join("\n");
}

export function applyTeamSuggestion(
  parsed: Record<string, unknown>,
  fallback: TeamTemplate
): TeamTemplate {
  const templateId =
    typeof parsed.templateId === "string" ? parsed.templateId.trim() : "";
  const base =
    templateId && TEMPLATE_IDS.has(templateId as TeamTemplateId)
      ? getTemplate(templateId)
      : fallback;

  const focusByName = new Map<string, string>();
  if (Array.isArray(parsed.agents)) {
    for (const item of parsed.agents) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const row = item as Record<string, unknown>;
      if (typeof row.name !== "string" || typeof row.focus !== "string") continue;
      const name = row.name.trim();
      const focus = row.focus.trim();
      if (name && focus) {
        focusByName.set(name, focus);
      }
    }
  }

  return {
    ...base,
    agents: base.agents.map((agent) => ({
      ...agent,
      focus: focusByName.get(agent.name) ?? agent.focus,
    })),
  };
}

export async function suggestTeamWithLlm(
  goal: string,
  topic: Topic,
  client?: TeamSuggestTextClient | null
): Promise<TeamTemplate> {
  const fallback = suggestTeam(goal, topic);
  if (!client || !goal.trim()) {
    return fallback;
  }

  try {
    const text = await client.completeText(buildTeamSuggestPrompt(goal, topic));
    const parsed = parseJsonObject(text);
    if (!parsed) {
      return fallback;
    }
    return applyTeamSuggestion(parsed, fallback);
  } catch {
    return fallback;
  }
}
