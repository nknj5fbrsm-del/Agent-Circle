import { randomUUID } from "crypto";
import type { CostEntry, UsageBreakdown } from "@agent-circle/shared";
import { getDb } from "../db";
import { estimateCostUsd } from "./pricing";

export interface RecordCostInput {
  sessionId: string;
  turnIndex: number;
  agentId?: string | null;
  usage: UsageBreakdown;
}

interface CostRow {
  id: string;
  session_id: string;
  turn_index: number;
  agent_id: string | null;
  usage_json: string;
  cost_usd: number | null;
  created_at: number;
}

function rowToCostEntry(row: CostRow): CostEntry {
  return {
    id: row.id,
    sessionId: row.session_id,
    turnIndex: row.turn_index,
    agentId: row.agent_id,
    usage: JSON.parse(row.usage_json) as UsageBreakdown,
    costUsd: row.cost_usd,
    createdAt: row.created_at,
  };
}

export async function recordCost(input: RecordCostInput): Promise<CostEntry> {
  const id = randomUUID();
  const createdAt = Date.now();
  const costUsd = estimateCostUsd(input.usage);

  await getDb().execute({
    sql: `
      INSERT INTO cost_entries (
        id, session_id, turn_index, agent_id, usage_json, cost_usd, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      id,
      input.sessionId,
      input.turnIndex,
      input.agentId ?? null,
      JSON.stringify(input.usage),
      costUsd,
      createdAt,
    ],
  });

  return {
    id,
    sessionId: input.sessionId,
    turnIndex: input.turnIndex,
    agentId: input.agentId ?? null,
    usage: input.usage,
    costUsd,
    createdAt,
  };
}

export async function sumSessionCost(sessionId: string): Promise<{
  usd: number;
  unknown: boolean;
  tokens: {
    input: number;
    output: number;
    cached: number;
    thinking: number;
  };
}> {
  const result = await getDb().execute({
    sql: "SELECT cost_usd, usage_json FROM cost_entries WHERE session_id = ? ORDER BY turn_index ASC",
    args: [sessionId],
  });

  let usd = 0;
  let unknown = false;
  const tokens = { input: 0, output: 0, cached: 0, thinking: 0 };
  for (const row of result.rows as Array<{
    cost_usd: number | null;
    usage_json: string;
  }>) {
    const usage = JSON.parse(row.usage_json) as UsageBreakdown;
    tokens.input += usage.inputTokens;
    tokens.output += usage.outputTokens;
    tokens.cached += usage.cachedTokens;
    tokens.thinking += usage.thinkingTokens;
    if (row.cost_usd === null) {
      unknown = true;
    } else {
      usd += row.cost_usd;
    }
  }
  return { usd, unknown, tokens };
}

export async function listCostEntries(sessionId: string): Promise<CostEntry[]> {
  const result = await getDb().execute({
    sql: "SELECT * FROM cost_entries WHERE session_id = ? ORDER BY turn_index ASC",
    args: [sessionId],
  });
  return (result.rows as unknown as CostRow[]).map(rowToCostEntry);
}
