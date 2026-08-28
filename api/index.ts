import { config as loadEnv } from "dotenv";
import { Hono } from "hono";
import { initDb } from "../apps/server/src/db.js";
import { loadDefaultPricing } from "../apps/server/src/cost/pricing.js";
import { createApiApp } from "../apps/server/src/app.js";

loadEnv();

let appPromise: Promise<Hono> | null = null;

async function getApp(): Promise<Hono> {
  if (!appPromise) {
    appPromise = (async () => {
      await initDb();
      loadDefaultPricing();
      return createApiApp();
    })();
  }
  return appPromise;
}

export default async function handler(request: Request): Promise<Response> {
  const app = await getApp();
  return app.fetch(request);
}
