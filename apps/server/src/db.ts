import { createClient, type Client } from "@libsql/client";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

let client: Client | null = null;

export function resolveDatabaseUrl(path?: string): string {
  if (process.env.TURSO_DATABASE_URL) {
    return process.env.TURSO_DATABASE_URL;
  }
  if (process.env.LIBSQL_URL) {
    return process.env.LIBSQL_URL;
  }
  if (path === ":memory:") {
    return ":memory:";
  }
  const file = path ?? process.env.DB_PATH ?? "agent-circle.db";
  if (
    file.startsWith("file:") ||
    file.startsWith("libsql:") ||
    file.startsWith("http")
  ) {
    return file;
  }
  return `file:${file}`;
}

export function openDb(path?: string): Client {
  if (client) {
    client.close();
  }
  const url = resolveDatabaseUrl(path);
  const authToken = process.env.TURSO_AUTH_TOKEN;
  client = createClient({
    url,
    authToken: authToken || undefined,
  });
  return client;
}

export function getDb(): Client {
  if (!client) {
    openDb();
  }
  return client!;
}

export function closeDb(): void {
  if (client) {
    client.close();
    client = null;
  }
}

async function tableColumns(table: string): Promise<Set<string>> {
  const result = await getDb().execute(`PRAGMA table_info(${table})`);
  return new Set(
    result.rows.map((row) => String(row.name))
  );
}

export async function migrate(): Promise<void> {
  const sql = readFileSync(join(__dirname, "schema.sql"), "utf-8");
  await getDb().executeMultiple(sql);

  const columns = await tableColumns("sessions");
  if (!columns.has("soft_cost_usd")) {
    await getDb().execute(
      "ALTER TABLE sessions ADD COLUMN soft_cost_usd REAL NOT NULL DEFAULT 1"
    );
  }
  if (!columns.has("hard_cost_usd")) {
    await getDb().execute(
      "ALTER TABLE sessions ADD COLUMN hard_cost_usd REAL NOT NULL DEFAULT 5"
    );
  }
  if (!columns.has("result_markdown")) {
    await getDb().execute(
      "ALTER TABLE sessions ADD COLUMN result_markdown TEXT NOT NULL DEFAULT ''"
    );
  }
  if (!columns.has("revision_brief")) {
    await getDb().execute(
      "ALTER TABLE sessions ADD COLUMN revision_brief TEXT"
    );
  }
  if (!columns.has("revision_anchor_turn")) {
    await getDb().execute(
      "ALTER TABLE sessions ADD COLUMN revision_anchor_turn INTEGER"
    );
  }
}

export async function initDb(path?: string): Promise<Client> {
  openDb(path);
  await migrate();
  return getDb();
}
