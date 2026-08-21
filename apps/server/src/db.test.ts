import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { openDb, getDb } from "./db";

describe("db", () => {
  beforeEach(() => {
    openDb(":memory:");
  });

  it("enables foreign_keys pragma", () => {
    const row = getDb().pragma("foreign_keys", { simple: true }) as number;
    expect(row).toBe(1);
  });

  it("cascades agent delete when session is removed", () => {
    const db = getDb();
    db.exec(`
      INSERT INTO sessions (id, title, goal, topic, status, max_turns, max_agents, turn_count, created_at, updated_at)
      VALUES ('s1', 't', 'g', 'topic', 'paused', 10, 4, 0, 1, 1);
      INSERT INTO agents (id, session_id, name, role, focus, avatar_key, status, sort_order)
      VALUES ('a1', 's1', 'Agent', 'Role', 'focus', 'A', 'waiting', 0);
    `);
    db.exec("DELETE FROM sessions WHERE id = 's1'");
    const agents = db.prepare("SELECT id FROM agents WHERE session_id = 's1'").all();
    expect(agents).toHaveLength(0);
  });

  it("adds cost limits when opening an existing database", () => {
    const directory = mkdtempSync(join(tmpdir(), "agent-circle-"));
    const path = join(directory, "legacy.db");
    const legacy = new Database(path);
    legacy.exec(`
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, goal TEXT NOT NULL, topic TEXT NOT NULL,
        status TEXT NOT NULL, max_turns INTEGER NOT NULL, max_agents INTEGER NOT NULL,
        turn_count INTEGER NOT NULL DEFAULT 0, pending_gate_json TEXT,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      INSERT INTO sessions VALUES ('s1', 'Alt', 'Ziel', 'project', 'paused', 10, 4, 0, NULL, 1, 1);
    `);
    legacy.close();

    openDb(path);
    const row = getDb()
      .prepare("SELECT soft_cost_usd, hard_cost_usd FROM sessions WHERE id = 's1'")
      .get() as { soft_cost_usd: number; hard_cost_usd: number };
    expect(row).toEqual({ soft_cost_usd: 1, hard_cost_usd: 5 });

    openDb(":memory:");
    rmSync(directory, { recursive: true, force: true });
  });
});
