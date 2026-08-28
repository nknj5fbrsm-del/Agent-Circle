import Database from "better-sqlite3";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

let db: Database.Database | null = null;

export function openDb(path: string): Database.Database {
  if (db) {
    db.close();
  }
  db = new Database(path);
  db.pragma("foreign_keys = ON");
  migrate();
  return db;
}

export function migrate(): void {
  const sql = readFileSync(join(__dirname, "schema.sql"), "utf-8");
  const database = getDb();
  database.exec(sql);
  const columns = new Set(
    (database.pragma("table_info(sessions)") as Array<{ name: string }>).map(
      (column) => column.name
    )
  );
  if (!columns.has("soft_cost_usd")) {
    database.exec(
      "ALTER TABLE sessions ADD COLUMN soft_cost_usd REAL NOT NULL DEFAULT 1"
    );
  }
  if (!columns.has("hard_cost_usd")) {
    database.exec(
      "ALTER TABLE sessions ADD COLUMN hard_cost_usd REAL NOT NULL DEFAULT 5"
    );
  }
  if (!columns.has("result_markdown")) {
    database.exec(
      "ALTER TABLE sessions ADD COLUMN result_markdown TEXT NOT NULL DEFAULT ''"
    );
  }
  if (!columns.has("revision_brief")) {
    database.exec("ALTER TABLE sessions ADD COLUMN revision_brief TEXT");
  }
  if (!columns.has("revision_anchor_turn")) {
    database.exec(
      "ALTER TABLE sessions ADD COLUMN revision_anchor_turn INTEGER"
    );
  }
}

export function getDb(): Database.Database {
  if (!db) {
    throw new Error("Database not open. Call openDb() first.");
  }
  return db;
}
