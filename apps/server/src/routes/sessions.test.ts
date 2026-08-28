import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "../db";
import { getSession } from "../repos/sessions";
import { createSessionApp } from "./sessions";

const input = {
  title: "Launch",
  goal: "Plan the launch",
  topic: "project",
  templateId: "project-plan",
  maxTurns: 3,
  maxAgents: 6,
};

describe("session HTTP API", () => {
  beforeEach(() => {
    openDb(":memory:");
  });

  it("lists sessions newest first and deletes a session", async () => {
    const app = createSessionApp();

    const first = await (
      await app.request("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, title: "Erste", goal: "Erste" }),
      })
    ).json();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await (
      await app.request("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, title: "Zweite", goal: "Zweite" }),
      })
    ).json();

    const listed = await app.request("/api/sessions");
    expect(listed.status).toBe(200);
    const sessions = await listed.json();
    expect(sessions.map((item: { id: string }) => item.id)).toEqual([
      second.session.id,
      first.session.id,
    ]);
    expect(sessions[0]).toMatchObject({
      title: "Zweite",
      status: "paused",
      turnCount: 0,
      topic: "project",
    });

    const deleted = await app.request(`/api/sessions/${first.session.id}`, {
      method: "DELETE",
    });
    expect(deleted.status).toBe(204);

    const afterDelete = await (await app.request("/api/sessions")).json();
    expect(afterDelete.map((item: { id: string }) => item.id)).toEqual([
      second.session.id,
    ]);

    const missing = await app.request(`/api/sessions/${first.session.id}`, {
      method: "DELETE",
    });
    expect(missing.status).toBe(404);
  });

  it("creates a session and returns its agents from GET", async () => {
    const app = createSessionApp();

    const createdResponse = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json();
    expect(created.session).toMatchObject({
      title: input.title,
      goal: input.goal,
      topic: input.topic,
      status: "paused",
      maxTurns: 3,
      maxAgents: 6,
      softCostUsd: 0.5,
      hardCostUsd: 2,
    });
    expect(created.agents).toHaveLength(4);

    const response = await app.request(`/api/sessions/${created.session.id}`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(created);
  });

  it("supports templates, lifecycle actions, and missing-session errors", async () => {
    const app = createSessionApp();
    const templates = await app.request("/api/templates");
    expect(templates.status).toBe(200);
    expect(await templates.json()).toHaveLength(8);

    const createdResponse = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, maxTurns: 40 }),
    });
    const created = await createdResponse.json();
    const id = created.session.id as string;

    for (const [action, status] of [
      ["start", "running"],
      ["pause", "paused"],
      ["resume", "running"],
      ["stop", "done"],
    ] as const) {
      const response = await app.request(`/api/sessions/${id}/${action}`, {
        method: "POST",
      });
      expect(response.status).toBe(200);
      expect((await response.json()).status).toBe(status);
    }

    const missing = await app.request("/api/sessions/missing");
    expect(missing.status).toBe(404);
  });

  it("validates create input", async () => {
    const app = createSessionApp();
    const response = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "", goal: "Goal", topic: "other" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: expect.any(String) });
  });

  it("validates and stores custom cost limits", async () => {
    const app = createSessionApp();
    const invalid = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, softCostUsd: 2, hardCostUsd: 1 }),
    });
    expect(invalid.status).toBe(400);

    const created = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, softCostUsd: 0.5, hardCostUsd: 2 }),
    });
    expect((await created.json()).session).toMatchObject({
      softCostUsd: 0.5,
      hardCostUsd: 2,
    });
  });

  it("approves and rejects pending gates", async () => {
    const app = createSessionApp({
      providerFactory: () => ({
        complete: async () => ({
          text: JSON.stringify({
            gate: "finish",
            summary: "Session complete",
            payload: {},
          }),
          usage: {
            inputTokens: 1,
            outputTokens: 1,
            cachedTokens: 0,
            thinkingTokens: 0,
            modelVersion: "mock",
          },
        }),
      }),
    });
    const createdResponse = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const created = await createdResponse.json();
    const id = created.session.id as string;

    await app.request(`/api/sessions/${id}/start`, { method: "POST" });
    await vi.waitFor(() => {
      expect(getSession(id)?.status).toBe("awaiting_approval");
    });
    const rejected = await app.request(
      `/api/sessions/${id}/gates/${getSession(id)?.pendingGate?.id}/reject`,
      { method: "POST" }
    );
    expect(rejected.status).toBe(200);

    await vi.waitFor(() => {
      expect(getSession(id)?.status).toBe("awaiting_approval");
    });
    const approved = await app.request(
      `/api/sessions/${id}/gates/${getSession(id)?.pendingGate?.id}/approve`,
      { method: "POST" }
    );
    expect(approved.status).toBe(200);
    expect((await approved.json()).status).toBe("done");
  });

  it("returns session messages", async () => {
    const app = createSessionApp();
    const createdResponse = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const created = await createdResponse.json();
    const id = created.session.id as string;

    const response = await app.request(`/api/sessions/${id}/messages`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("streams engine events as SSE", async () => {
    const app = createSessionApp();
    const createdResponse = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, maxTurns: 40 }),
    });
    const created = await createdResponse.json();
    const id = created.session.id as string;

    const eventsResponse = await app.request(`/api/sessions/${id}/events`);
    expect(eventsResponse.status).toBe(200);
    expect(eventsResponse.headers.get("content-type")).toContain(
      "text/event-stream"
    );

    await app.request(`/api/sessions/${id}/start`, { method: "POST" });
    const reader = eventsResponse.body!.getReader();
    const first = await reader.read();
    const chunk = new TextDecoder().decode(first.value);
    expect(chunk).toContain("event: session_updated");
    expect(chunk).toContain('"status":"running"');
    await reader.cancel();
  });
});
