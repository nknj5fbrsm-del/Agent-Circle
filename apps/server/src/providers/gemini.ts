import { GoogleGenAI, type GenerateContentResponseUsageMetadata } from "@google/genai";
import type { UsageBreakdown } from "@agent-circle/shared";
import type { AgentCompleteContext, LlmProvider, ProviderResult } from "./types";

export function buildSystemInstruction(ctx: AgentCompleteContext): string {
  return [
    `You are ${ctx.agentName} in a ${ctx.topic} session.`,
    `Session goal: ${ctx.sessionGoal}`,
    `Your role: ${ctx.agentRole}`,
    `Your focus: ${ctx.agentFocus}`,
    "Antworte auf Deutsch. Formuliere insbesondere alle Gate-Zusammenfassungen auf Deutsch.",
    `Agents (use these ids for focus_change):\n${JSON.stringify(ctx.agents)}`,
    [
      "When approval is required, reply with only one JSON object:",
      '{"gate":"spawn_agent|focus_change|finish|continue_limits","summary":"...","payload":{...}}',
      "Payloads:",
      'spawn_agent: {"name":"...","role":"...","focus":"...","avatarKey":"optional"}',
      'focus_change: {"agentId":"an id from Agents","focus":"..."}',
      "finish: {}",
      'continue_limits: {"additionalTurns":100}',
      "Otherwise, reply with the next discussion message and no gate JSON.",
    ].join("\n"),
  ].join("\n\n");
}

function mapUsageMetadata(
  meta: GenerateContentResponseUsageMetadata | undefined,
  modelVersion: string
): UsageBreakdown {
  return {
    inputTokens: meta?.promptTokenCount ?? 0,
    outputTokens: meta?.candidatesTokenCount ?? 0,
    cachedTokens: meta?.cachedContentTokenCount ?? 0,
    thinkingTokens: meta?.thoughtsTokenCount ?? 0,
    modelVersion,
  };
}

function buildContents(ctx: AgentCompleteContext) {
  return ctx.recentMessages.map((msg) => ({
    role: msg.from === ctx.agentName ? ("model" as const) : ("user" as const),
    parts: [{ text: `[${msg.type}] ${msg.from}: ${msg.body}` }],
  }));
}

export function createGeminiProvider(options?: {
  apiKey?: string;
  model?: string;
}): LlmProvider {
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  const model = options?.model ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required");
  }

  const ai = new GoogleGenAI({ apiKey });

  return {
    async complete(ctx: AgentCompleteContext): Promise<ProviderResult> {
      const contents = buildContents(ctx);
      const response = await ai.models.generateContent({
        model,
        contents: contents.length > 0 ? contents : [{ role: "user", parts: [{ text: "Continue the discussion." }] }],
        config: {
          systemInstruction: buildSystemInstruction(ctx),
        },
      });

      const modelVersion = response.modelVersion ?? model;
      return {
        text: response.text ?? "",
        usage: mapUsageMetadata(response.usageMetadata, modelVersion),
      };
    },
  };
}
