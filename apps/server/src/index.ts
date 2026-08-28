import { config as loadEnv } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { serve } from "@hono/node-server";
import { openDb } from "./db";
import { loadDefaultPricing, refreshPricingIfDue } from "./cost/pricing";
import { createServerApp } from "./app";

const here = dirname(fileURLToPath(import.meta.url));
const rootEnv = loadEnv({ path: resolve(here, "../../../.env") });
const localEnv = loadEnv({ path: resolve(here, "../.env"), override: true });
if (!rootEnv.parsed && !localEnv.parsed) {
  console.warn("No .env loaded (expected repo-root .env or apps/server/.env)");
}

export function createApp(options?: { dbPath?: string }) {
  openDb(options?.dbPath ?? process.env.DB_PATH ?? "agent-circle.db");
  loadDefaultPricing();
  void refreshPricingIfDue().catch((error) => {
    console.warn(
      "Pricing refresh failed; using defaults:",
      error instanceof Error ? error.message : String(error)
    );
  });
  return createServerApp();
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  const port = Number.parseInt(process.env.PORT ?? "8787", 10);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  const provider = process.env.LLM_PROVIDER ?? "mock";
  if (provider === "gemini" && !process.env.GEMINI_API_KEY) {
    throw new Error("LLM_PROVIDER=gemini requires GEMINI_API_KEY in .env");
  }
  const hostname = process.env.HOST ?? "127.0.0.1";
  const app = createApp();
  serve({ fetch: app.fetch, port, hostname }, () => {
    console.log(`Agent Circle server listening on http://${hostname}:${port}`);
    console.log(`LLM_PROVIDER=${provider}`);
    if (process.env.ACCESS_TOKEN?.trim()) {
      console.log("ACCESS_TOKEN=set (API geschützt)");
    }
  });
}
