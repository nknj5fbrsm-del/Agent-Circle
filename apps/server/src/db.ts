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
  getDb().exec(sql);
}

export function getDb(): Database.Database {
  if (!db) {
    throw new Error("Database not open. Call openDb() first.");
  }
  return db;
}
