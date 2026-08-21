import { config as loadEnv } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { serve } from "@hono/node-server";
import { openDb } from "./db";
import { loadDefaultPricing, refreshPricingIfDue } from "./cost/pricing";
import { createSessionApp } from "./routes/sessions";

const here = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(here, "../../../.env") });
loadEnv({ path: resolve(here, "../.env"), override: true });

export function createApp(options?: { dbPath?: string }) {
  openDb(options?.dbPath ?? process.env.DB_PATH ?? "agent-circle.db");
  loadDefaultPricing();
  void refreshPricingIfDue().catch((error) => {
    console.warn(
      "Pricing refresh failed; using defaults:",
      error instanceof Error ? error.message : String(error)
    );
  });
  return createSessionApp();
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  const port = Number.parseInt(process.env.PORT ?? "8787", 10);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  const provider = process.env.LLM_PROVIDER ?? "mock";
  const app = createApp();
  serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
    console.log(`Agent Circle server listening on http://127.0.0.1:${port}`);
    console.log(`LLM_PROVIDER=${provider}`);
  });
}
