import { describe, it, expect, beforeEach } from "vitest";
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
});
