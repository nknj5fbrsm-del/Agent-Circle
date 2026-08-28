import { closeDb, initDb } from "../db";
import { loadDefaultPricing } from "../cost/pricing";

export async function setupTestDb(): Promise<void> {
  closeDb();
  await initDb(":memory:");
  loadDefaultPricing();
}
