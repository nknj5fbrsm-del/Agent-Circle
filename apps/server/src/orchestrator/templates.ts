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
    name: "Brainstorm (4 agents)",
    agents: [
      { name: "Facilitator", role: "Moderator", focus: "Guide ideation and synthesize themes", avatarKey: "F" },
      { name: "Explorer", role: "Idea generator", focus: "Generate diverse unconventional options", avatarKey: "E" },
      { name: "Critic", role: "Constructive critic", focus: "Identify weaknesses and sharpen ideas", avatarKey: "C" },
      { name: "Builder", role: "Concept developer", focus: "Turn promising ideas into concrete concepts", avatarKey: "B" },
    ],
  },
  {
    id: "project-plan",
    name: "Project plan",
    agents: [
      { name: "Planner", role: "Project planner", focus: "Create milestones, sequencing, and ownership", avatarKey: "P" },
      { name: "Researcher", role: "Domain researcher", focus: "Surface assumptions, constraints, and evidence", avatarKey: "R" },
      { name: "Risk Lead", role: "Risk analyst", focus: "Identify dependencies, risks, and mitigations", avatarKey: "K" },
      { name: "Reviewer", role: "Quality reviewer", focus: "Check completeness and practical feasibility", avatarKey: "V" },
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
