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

export function recordCost(input: RecordCostInput): CostEntry {
  const db = getDb();
  const id = randomUUID();
  const createdAt = Date.now();
  const costUsd = estimateCostUsd(input.usage);

  db.prepare(`
    INSERT INTO cost_entries (
      id, session_id, turn_index, agent_id, usage_json, cost_usd, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.sessionId,
    input.turnIndex,
    input.agentId ?? null,
    JSON.stringify(input.usage),
    costUsd,
    createdAt
  );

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

export function sumSessionCost(sessionId: string): {
  usd: number;
  unknown: boolean;
  tokens: {
    input: number;
    output: number;
    cached: number;
    thinking: number;
  };
} {
  const rows = getDb()
    .prepare(
      "SELECT cost_usd, usage_json FROM cost_entries WHERE session_id = ? ORDER BY turn_index ASC"
    )
    .all(sessionId) as Array<{ cost_usd: number | null; usage_json: string }>;

  let usd = 0;
  let unknown = false;
  const tokens = { input: 0, output: 0, cached: 0, thinking: 0 };
  for (const row of rows) {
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

export function listCostEntries(sessionId: string): CostEntry[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM cost_entries WHERE session_id = ? ORDER BY turn_index ASC"
    )
    .all(sessionId) as CostRow[];
  return rows.map(rowToCostEntry);
}
