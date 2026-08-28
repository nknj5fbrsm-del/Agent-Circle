import { GoogleGenAI, type GenerateContentResponseUsageMetadata } from "@google/genai";
import type { UsageBreakdown } from "@agent-circle/shared";
import {
  getAppAgentInstructions,
  getAppPhaseInstructions,
  getAppTurnTypeHint,
  APP_SESSION_INSTRUCTIONS,
} from "../orchestrator/app-software-process";
import {
  getSunoAgentInstructions,
  getSunoPhaseInstructions,
  getSunoTurnTypeHint,
  listSunoPackageIssues,
  SUNO_SESSION_INSTRUCTIONS,
} from "../orchestrator/suno-prompt";
import type { AgentCompleteContext, LlmProvider, ProviderResult } from "./types";

function processHints(ctx: AgentCompleteContext): {
  agentHint: string | null;
  phaseHint: string | null;
  turnHint: string | null;
  resultDocRules: string[];
  languageNote: string;
} {
  const turnType = ctx.creativeTurnType ?? ctx.sunoTurnType;

  if (ctx.resultFormat === "suno") {
    const packageIssues =
      ctx.currentResult.trim() &&
      (turnType === "review" || turnType === "assemble" || turnType === "signoff")
        ? listSunoPackageIssues(ctx.currentResult)
        : [];
    return {
      agentHint: getSunoAgentInstructions(ctx.agentName),
      phaseHint: getSunoPhaseInstructions(
        ctx.turnCount,
        ctx.agentCount,
        ctx.agentName,
        ctx.revisionAnchorTurn,
        ctx.revisionBrief
      ),
      turnHint: turnType ? getSunoTurnTypeHint(turnType, ctx.agentName) : null,
      languageNote:
        "Antworte auf Deutsch im Verlauf. Gate-Zusammenfassungen auf Deutsch. Style-Prompt im Ergebnis: Englisch.",
      resultDocRules: [
        SUNO_SESSION_INSTRUCTIONS,
        getSunoPhaseInstructions(
          ctx.turnCount,
          ctx.agentCount,
          ctx.agentName,
          ctx.revisionAnchorTurn,
          ctx.revisionBrief
        ),
        turnType ? getSunoTurnTypeHint(turnType, ctx.agentName) : null,
        packageIssues.length > 0
          ? `PAKET-CHECKS: ${packageIssues.join("; ")}`
          : null,
        ctx.revisionBrief?.trim()
          ? `REVISION — Änderungswünsche des Nutzers:\n${ctx.revisionBrief.trim()}`
          : null,
        "Aktueller Stand:",
        ctx.currentResult.trim() ? ctx.currentResult : "(noch leer)",
        "Ergebnis-Dokument nur in Decision-Phase (## Entscheidungen), Montage (Suno Prompt) oder Revision-Montage — sonst kein result.",
        'Decision/Montage: {"result":"<volldokument>","message":"<Verlaufs-Beitrag — Pflicht>"}',
      ].filter((line): line is string => Boolean(line)),
    };
  }

  if (ctx.resultFormat === "app") {
    return {
      agentHint: getAppAgentInstructions(ctx.agentName),
      phaseHint: getAppPhaseInstructions(
        ctx.turnCount,
        ctx.agentCount,
        ctx.agentName,
        ctx.revisionAnchorTurn,
        ctx.revisionBrief
      ),
      turnHint: turnType ? getAppTurnTypeHint(turnType, ctx.agentName) : null,
      languageNote:
        "Antworte auf Deutsch. Gate-Zusammenfassungen auf Deutsch. Spec und UX-Beschreibungen auf Deutsch.",
      resultDocRules: [
        APP_SESSION_INSTRUCTIONS,
        getAppPhaseInstructions(
          ctx.turnCount,
          ctx.agentCount,
          ctx.agentName,
          ctx.revisionAnchorTurn,
          ctx.revisionBrief
        ),
        turnType ? getAppTurnTypeHint(turnType, ctx.agentName) : null,
        ctx.revisionBrief?.trim()
          ? `REVISION — Änderungswünsche des Nutzers:\n${ctx.revisionBrief.trim()}`
          : null,
        "Aktueller Stand:",
        ctx.currentResult.trim() ? ctx.currentResult : "(noch leer)",
        "Ergebnis-Dokument nur in Decision-Phase (## Entscheidungen), Montage (Spec-Monteur) oder Revision-Montage — sonst kein result.",
        'Decision/Montage: {"result":"<volldokument>","message":"<Verlaufs-Beitrag — Pflicht>"}',
      ].filter((line): line is string => Boolean(line)),
    };
  }

  return {
    agentHint: null,
    phaseHint: null,
    turnHint: null,
    languageNote:
      "Antworte auf Deutsch im Verlauf. Gate-Zusammenfassungen auf Deutsch.",
    resultDocRules: [
      "Es gibt ein gemeinsames Ergebnis-Dokument (Markdown) für die Session.",
      "Aktueller Stand:",
      ctx.currentResult.trim() ? ctx.currentResult : "(noch leer)",
      "Wenn du das Ergebnis fortschreibst, antworte mit nur einem JSON-Objekt:",
      '{"result":"<vollständiges Markdown>","message":"<dein sichtbarer Beitrag für den Verlauf — Pflicht>"}',
    ],
  };
}

export function buildSystemInstruction(ctx: AgentCompleteContext): string {
  const hints = processHints(ctx);
  const phase = ctx.creativePhase ?? ctx.sunoCreativePhase;
  const turnType = ctx.creativeTurnType ?? ctx.sunoTurnType;

  return [
    `You are ${ctx.agentName} in a ${ctx.topic} session.`,
    `Session goal: ${ctx.sessionGoal}`,
    `Your role: ${ctx.agentRole}`,
    `Your focus: ${ctx.agentFocus}`,
    phase
      ? `Kreativ-Phase: ${phase}, Zug-Typ: ${turnType ?? "—"}, Zug ${ctx.turnCount + 1}.`
      : `Zug ${ctx.turnCount + 1}.`,
    hints.agentHint ? `Rollen-Hinweis: ${hints.agentHint}` : null,
    hints.languageNote,
    "Jeder Zug braucht Substanz im Verlauf: Fließtext oder JSON mit \"message\" — reines Lob ist verboten.",
    "NUTZER IM TEAM: Wenn nur der menschliche Nutzer etwas weiß (Präferenz, Fakten, Scope, Zielgruppe, Constraints), stelle KEINE Vermutung an. Nutze gate ask_user — der Nutzer antwortet und die Session pausiert bis dahin.",
    "Nachrichten von \"Nutzer\" im Verlauf sind verbindliche Antworten — darauf aufbauen, nicht erneut raten.",
    `Agents (use these ids for focus_change):\n${JSON.stringify(ctx.agents)}`,
    [
      ...hints.resultDocRules,
      "Ersetze immer das komplette Dokument, nicht nur einen Diff.",
      "When approval is required, reply with only one JSON object:",
      '{"gate":"spawn_agent|focus_change|finish|continue_limits|ask_user","summary":"...","payload":{...},"message":"<optional, sichtbarer Verlaufs-Beitrag>"}',
      "Bei Gates: \"summary\" beschreibt die Freigabe; setze zusätzlich \"message\" für den sichtbaren Team-Beitrag.",
      "Du darfst in dem Gate-JSON zusätzlich \"result\" setzen.",
      "Payloads:",
      'spawn_agent: {"name":"...","role":"...","focus":"...","avatarKey":"optional"}',
      'focus_change: {"agentId":"an id from Agents","focus":"..."}',
      "finish: {}",
      'continue_limits: {"additionalTurns":100}',
      'ask_user: {"question":"Konkrete Frage an den Nutzer"} — summary kurz, question vollständig.',
      "Sonst: Diskussionsbeitrag als Fließtext ohne JSON.",
    ].join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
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

export function buildContents(ctx: AgentCompleteContext) {
  const contents = ctx.recentMessages.map((msg) => ({
    role: msg.from === ctx.agentName ? ("model" as const) : ("user" as const),
    parts: [{ text: `[${msg.type}] ${msg.from}: ${msg.body}` }],
  }));

  if (contents.length === 0) {
    return [
      {
        role: "user" as const,
        parts: [{ text: "Beginne deinen Beitrag zur Session." }],
      },
    ];
  }

  if (contents[0].role === "model") {
    contents.unshift({
      role: "user",
      parts: [{ text: "Bisheriger Verlauf (Auszug):" }],
    });
  }

  if (contents[contents.length - 1].role === "model") {
    contents.push({
      role: "user",
      parts: [
        {
          text: `Jetzt bist du ${ctx.agentName}. Schreibe deinen nächsten Beitrag.`,
        },
      ],
    });
  }

  return contents;
}

export function createGeminiProvider(options?: {
  apiKey?: string;
  model?: string;
}): LlmProvider {
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  const model = options?.model ?? process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required");
  }

  const ai = new GoogleGenAI({ apiKey });

  return {
    async complete(ctx: AgentCompleteContext): Promise<ProviderResult> {
      const contents = buildContents(ctx);
      const response = await ai.models.generateContent({
        model,
        contents,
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

/** Lightweight text completion for one-shot helpers (e.g. team suggest). */
export function createGeminiTextClient(options?: {
  apiKey?: string;
  model?: string;
}): { completeText(prompt: string): Promise<string> } {
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  const model = options?.model ?? process.env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required");
  }

  const ai = new GoogleGenAI({ apiKey });

  return {
    async completeText(prompt: string): Promise<string> {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        config: {
          temperature: 0.4,
        },
      });
      return response.text ?? "";
    },
  };
}
