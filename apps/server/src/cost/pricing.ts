import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import type { UsageBreakdown } from "@agent-circle/shared";
import { getDb } from "../db";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Paid-tier rates locked from Google Gemini API pricing.
 * Mirror: pricing.defaults.json (refresh via refreshPricingIfDue, not live HTML scrape).
 * Source: https://ai.google.dev/gemini-api/docs/pricing — as of 2026-08-27
 * Default runtime model: gemini-3.1-flash-lite ($0.25/$1.50). 2.5-Familie oft für neue Keys gesperrt.
 */
export interface ModelPricing {
  inputPerMillion: number;
  outputPerMillion: number;
  cachedPerMillion: number;
  thinkingPerMillion: number;
}

export const HARDCODED_DEFAULTS: Record<string, ModelPricing> = {
  "gemini-2.5-flash-lite": {
    inputPerMillion: 0.1,
    outputPerMillion: 0.4,
    cachedPerMillion: 0.01,
    thinkingPerMillion: 0.4,
  },
  "gemini-2.5-flash": {
    inputPerMillion: 0.3,
    outputPerMillion: 2.5,
    cachedPerMillion: 0.03,
    thinkingPerMillion: 2.5,
  },
  "gemini-3.1-flash-lite": {
    inputPerMillion: 0.25,
    outputPerMillion: 1.5,
    cachedPerMillion: 0.025,
    thinkingPerMillion: 1.5,
  },
  "gemini-3.5-flash-lite": {
    inputPerMillion: 0.3,
    outputPerMillion: 2.5,
    cachedPerMillion: 0.03,
    thinkingPerMillion: 2.5,
  },
  "gemini-3-flash-preview": {
    inputPerMillion: 0.5,
    outputPerMillion: 3.0,
    cachedPerMillion: 0.05,
    thinkingPerMillion: 3.0,
  },
  "gemini-3.6-flash": {
    inputPerMillion: 1.5,
    outputPerMillion: 7.5,
    cachedPerMillion: 0.15,
    thinkingPerMillion: 7.5,
  },
  mock: {
    inputPerMillion: 0,
    outputPerMillion: 0,
    cachedPerMillion: 0,
    thinkingPerMillion: 0,
  },
};

interface PricingJson {
  models: Record<string, ModelPricing>;
  source?: string;
  asOf?: string;
}

const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

let pricingCache: Map<string, ModelPricing> = new Map();
let lastRefreshAt = 0;

function upsertPricingTable(models: Record<string, ModelPricing>): void {
  try {
    const db = getDb();
    const now = Date.now();
    void db
      .batch(
      Object.entries(models).map(([modelVersion, rates]) => ({
        sql: `
          INSERT INTO pricing_meta (
            model_version, input_per_million, output_per_million,
            cached_per_million, thinking_per_million, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(model_version) DO UPDATE SET
            input_per_million = excluded.input_per_million,
            output_per_million = excluded.output_per_million,
            cached_per_million = excluded.cached_per_million,
            thinking_per_million = excluded.thinking_per_million,
            updated_at = excluded.updated_at
        `,
        args: [
          modelVersion,
          rates.inputPerMillion,
          rates.outputPerMillion,
          rates.cachedPerMillion,
          rates.thinkingPerMillion,
          now,
        ],
      })),
      "write"
    )
      .catch(() => undefined);
  } catch {
    // DB may not be open (pricing-only unit tests)
  }
}

function loadIntoCache(models: Record<string, ModelPricing>): void {
  pricingCache = new Map(Object.entries(models));
}

export function loadDefaultPricing(): void {
  loadIntoCache(HARDCODED_DEFAULTS);
  upsertPricingTable(HARDCODED_DEFAULTS);
}

function readPricingJson(path: string): PricingJson {
  const raw = readFileSync(path, "utf-8");
  const parsed = JSON.parse(raw) as PricingJson;
  if (!parsed.models || typeof parsed.models !== "object") {
    throw new Error(`Invalid pricing file: ${path}`);
  }
  return parsed;
}

function mergePricing(
  base: Record<string, ModelPricing>,
  override: Record<string, ModelPricing>
): Record<string, ModelPricing> {
  return { ...base, ...override };
}

function loadPricingFromFiles(): Record<string, ModelPricing> {
  const defaultsPath = join(__dirname, "pricing.defaults.json");
  if (!existsSync(defaultsPath)) {
    throw new Error(`Missing pricing mirror: ${defaultsPath}`);
  }
  const defaults = readPricingJson(defaultsPath).models;

  const overridePath = join(__dirname, "pricing.override.json");
  if (existsSync(overridePath)) {
    const override = readPricingJson(overridePath).models;
    return mergePricing(defaults, override);
  }
  return defaults;
}

export function estimateCostUsd(usage: UsageBreakdown): number | null {
  const rates = pricingCache.get(usage.modelVersion);
  if (!rates) {
    return null;
  }
  const uncachedInputTokens = Math.max(
    0,
    usage.inputTokens - usage.cachedTokens
  );
  return (
    (uncachedInputTokens * rates.inputPerMillion +
      usage.outputTokens * rates.outputPerMillion +
      usage.cachedTokens * rates.cachedPerMillion +
      usage.thinkingTokens * rates.thinkingPerMillion) /
    1_000_000
  );
}

/**
 * MVP refresh: reload from checked-in mirror (+ optional local override).
 * TODO: HTTP fetch against live Google pricing page when stable API exists.
 */
export async function refreshPricingIfDue(): Promise<boolean> {
  if (Date.now() - lastRefreshAt < REFRESH_INTERVAL_MS) {
    return false;
  }

  const models = loadPricingFromFiles();
  loadIntoCache(models);
  upsertPricingTable(models);
  lastRefreshAt = Date.now();
  return true;
}

/** Test helper: reset refresh throttle */
export function _resetRefreshState(): void {
  lastRefreshAt = 0;
}
