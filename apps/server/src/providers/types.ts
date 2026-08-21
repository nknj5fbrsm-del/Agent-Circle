import type { UsageBreakdown } from "@agent-circle/shared";

export interface AgentCompleteContext {
  sessionGoal: string;
  agentName: string;
  agentRole: string;
  agentFocus: string;
  topic: "project" | "brainstorm";
  agents: Array<{
    id: string;
    name: string;
    role: string;
    focus: string;
  }>;
  recentMessages: { from: string; body: string; type: string }[];
}

export interface ProviderResult {
  text: string;
  usage: UsageBreakdown;
}

export interface LlmProvider {
  complete(ctx: AgentCompleteContext): Promise<ProviderResult>;
}
