import { describe, it, expect, beforeEach } from "vitest";
import { closeDb, getDb, initDb, migrate } from "./db";

describe("db", () => {
  beforeEach(async () => {
    closeDb();
    await initDb(":memory:");
  });

  it("enables foreign_keys pragma", async () => {
    const result = await getDb().execute("PRAGMA foreign_keys");
    expect(result.rows[0]?.foreign_keys ?? result.rows[0]?.[0]).toBe(1);
  });

  it("cascades agent delete when session is removed", async () => {
    await getDb().executeMultiple(`
      INSERT INTO sessions (id, title, goal, topic, status, max_turns, max_agents, turn_count, created_at, updated_at)
      VALUES ('s1', 't', 'g', 'topic', 'paused', 10, 4, 0, 1, 1);
      INSERT INTO agents (id, session_id, name, role, focus, avatar_key, status, sort_order)
      VALUES ('a1', 's1', 'Agent', 'Role', 'focus', 'A', 'waiting', 0);
    `);
    await getDb().execute("DELETE FROM sessions WHERE id = 's1'");
    const agents = await getDb().execute(
      "SELECT id FROM agents WHERE session_id = 's1'"
    );
    expect(agents.rows).toHaveLength(0);
  });

  it("migrate is idempotent", async () => {
    await migrate();
    await migrate();
    const result = await getDb().execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'"
    );
    expect(result.rows).toHaveLength(1);
  });
});
