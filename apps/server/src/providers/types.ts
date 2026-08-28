import type { UsageBreakdown } from "@agent-circle/shared";

export type ResultFormat = "default" | "suno" | "app";

export type CreativeTurnType =
  | "briefing"
  | "propose"
  | "critique"
  | "revise"
  | "decision"
  | "fragment"
  | "assemble"
  | "review"
  | "signoff";

/** @deprecated use CreativeTurnType */
export type SunoTurnType = CreativeTurnType;

export interface AgentCompleteContext {
  sessionGoal: string;
  agentName: string;
  agentRole: string;
  agentFocus: string;
  topic: "project" | "brainstorm";
  resultFormat: ResultFormat;
  turnCount: number;
  agentCount: number;
  creativeTurnType?: CreativeTurnType;
  creativePhase?: string;
  /** @deprecated use creativeTurnType */
  sunoTurnType?: CreativeTurnType;
  /** @deprecated use creativePhase */
  sunoCreativePhase?: string;
  revisionBrief?: string | null;
  revisionAnchorTurn?: number | null;
  currentResult: string;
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
