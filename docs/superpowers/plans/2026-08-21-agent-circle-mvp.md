# Agent Circle MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lokale Web-App, in der Gemini-Agenten zu Aufgabe/Brainstorm orchestriert kommunizieren — mit Gates, Limits, Live-Kosten und Avatar-UI (Layout B).

**Architecture:** Vite/React-UI + Node-Orchestrator; SQLite für Session/Messages/Ledger; Provider-Interface mit Gemini-Adapter; Live-Events per SSE. Bewusste Abweichung vom BYOK-Browser-Muster (Key nur serverseitig).

**Tech Stack:** TypeScript, Vite, React, Node (Express oder Hono), better-sqlite3, `@google/genai`, Vitest, SSE

**Spec:** `docs/superpowers/specs/2026-08-21-multi-agent-orchestrator-design.md` (Rev. 2 freigegeben)

**Projektpfad:** Neues Verzeichnis `/Users/nilspocklitz/Desktop/Cursor Projekte/agent-circle` (Sibling zum Spec-Repo). Spec/Plan bleiben vorerst hier; Code nur in `agent-circle`.

## Global Constraints

- API-Key nur serverseitig (`.env`), nie im Browser-Bundle
- SQLite Pflicht — kein JSON-File-Store
- Provider MVP: `complete(ctx) → { text, usage }` — kein Streaming
- Höchstens ein Agent `speaking` gleichzeitig
- Jeder LLM-Call: Systemkontext enthält fest Session-Ziel + Agent-Rolle/Fokus
- Defaults: `maxTurns=40`, `maxAgents=8`; Cost Soft/Hard konfigurierbar
- Gates: kein Auto-OK/Ablehnen; `awaiting_approval` darf unbegrenzt dauern
- Themenfelder MVP: `project` | `brainstorm` only
- UI-Sprache: Deutsch
- Tests: Vitest; TDD wo unten spezifiziert
- Commits: klein, conventional (`feat:`, `fix:`, `test:`)

---

## File Structure

```
agent-circle/
  package.json                 # workspaces: apps/web, apps/server, packages/shared
  .env.example
  apps/
    server/
      src/
        index.ts               # HTTP + SSE mount
        db.ts                  # SQLite open/migrate
        schema.sql
        routes/sessions.ts
        orchestrator/
          engine.ts            # turn loop, gates, limits
          context.ts           # build prompt (goal+role+window)
          templates.ts
        providers/
          types.ts
          gemini.ts
          mock.ts              # tests / offline
        cost/
          pricing.ts           # table + refresh stub
          ledger.ts
      src/**/*.test.ts
    web/
      src/
        main.tsx
        App.tsx
        api/client.ts
        hooks/useSessionEvents.ts
        components/
          Sidebar.tsx
          ViewSwitch.tsx
          ApprovalDock.tsx
          CostBar.tsx
          StartScreen.tsx
          views/GraphView.tsx
          views/TimelineView.tsx
        styles.css
  packages/
    shared/
      src/
        types.ts
        index.ts
```

---

### Task 1: Monorepo-Scaffold + Shared Types

**Files:**
- Create: `agent-circle/package.json`
- Create: `agent-circle/packages/shared/package.json`
- Create: `agent-circle/packages/shared/src/types.ts`
- Create: `agent-circle/packages/shared/src/index.ts`
- Create: `agent-circle/packages/shared/src/types.test.ts`
- Create: `agent-circle/.env.example`
- Create: `agent-circle/.gitignore`

**Interfaces:**
- Produces: Shared domain types used by server + web

- [ ] **Step 1: Create project root and gitignore**

```gitignore
node_modules/
dist/
.env
*.db
*.db-journal
.DS_Store
```

`.env.example`:

```
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
PORT=8787
```

- [ ] **Step 2: Write failing type-shape test**

`packages/shared/src/types.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { Session, Agent, Message, GateKind } from "./types";

describe("shared types", () => {
  it("allows a minimal session shape", () => {
    const session: Session = {
      id: "s1",
      title: "Test",
      goal: "Ideen für X",
      topic: "brainstorm",
      status: "running",
      maxTurns: 40,
      maxAgents: 8,
      turnCount: 0,
      createdAt: 0,
      updatedAt: 0,
    };
    expect(session.topic).toBe("brainstorm");
  });
});
```

- [ ] **Step 3: Implement types**

`packages/shared/src/types.ts`:

```ts
export type Topic = "project" | "brainstorm";
export type SessionStatus =
  | "running"
  | "paused"
  | "awaiting_approval"
  | "done"
  | "error"
  | "limit_reached";
export type AgentStatus = "waiting" | "speaking" | "error";
export type MessageType =
  | "idea"
  | "critique"
  | "question"
  | "decision"
  | "system";
export type GateKind = "spawn_agent" | "focus_change" | "finish" | "continue_limits";

export interface Session {
  id: string;
  title: string;
  goal: string;
  topic: Topic;
  status: SessionStatus;
  maxTurns: number;
  maxAgents: number;
  turnCount: number;
  pendingGate?: PendingGate | null;
  createdAt: number;
  updatedAt: number;
}

export interface PendingGate {
  id: string;
  kind: GateKind;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface Agent {
  id: string;
  sessionId: string;
  name: string;
  role: string;
  focus: string;
  avatarKey: string; // letter/color key
  status: AgentStatus;
  sortOrder: number;
}

export interface Message {
  id: string;
  sessionId: string;
  fromAgentId: string | null;
  toAgentId: string | null; // null = broadcast
  type: MessageType;
  body: string;
  createdAt: number;
}

export interface UsageBreakdown {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  modelVersion: string;
}

export interface CostEntry {
  id: string;
  sessionId: string;
  turnIndex: number;
  agentId: string | null;
  usage: UsageBreakdown;
  costUsd: number | null; // null = unknown model
  createdAt: number;
}

export interface SessionEvent {
  type:
    | "session_updated"
    | "agent_updated"
    | "message_created"
    | "cost_updated"
    | "gate_pending"
    | "error";
  payload: unknown;
}
```

`packages/shared/src/index.ts`: `export * from "./types";`

Root `package.json` (workspaces + vitest script). Server/web packages added in later tasks; shared must build/test first.

- [ ] **Step 4: Run test**

Run: `cd agent-circle && npm install && npx vitest run packages/shared/src/types.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git init  # if new repo
git add -A && git commit -m "feat: scaffold shared domain types"
```

---

### Task 2: SQLite Schema + Session Repository

**Files:**
- Create: `agent-circle/apps/server/package.json`
- Create: `agent-circle/apps/server/src/db.ts`
- Create: `agent-circle/apps/server/src/schema.sql`
- Create: `agent-circle/apps/server/src/repos/sessions.ts`
- Create: `agent-circle/apps/server/src/repos/sessions.test.ts`

**Interfaces:**
- Consumes: shared `Session`, `Agent`, `Message`, `CostEntry`, `PendingGate`
- Produces: `createSession`, `getSession`, `listAgents`, `insertMessage`, `setPendingGate`, `clearPendingGate`, `updateSessionStatus`, `incrementTurn`

- [ ] **Step 1: Failing test — create + reload session**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { openDb } from "../db";
import { createSession, getSession, listAgents } from "./sessions";

describe("sessions repo", () => {
  beforeEach(() => {
    openDb(":memory:");
  });

  it("creates session with agents and reloads", () => {
    const { session } = createSession({
      title: "Kampagne",
      goal: "Brainstorm Q3",
      topic: "brainstorm",
      maxTurns: 40,
      maxAgents: 8,
      agents: [
        { name: "Moderator", role: "Moderator", focus: "leitet", avatarKey: "M" },
        { name: "Ideengeber", role: "Ideengeber", focus: "ideen", avatarKey: "I" },
      ],
    });
    const loaded = getSession(session.id);
    expect(loaded?.goal).toBe("Brainstorm Q3");
    expect(listAgents(session.id)).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run — expect FAIL (modules missing)**

- [ ] **Step 3: Implement schema + db + repo**

`schema.sql` tables: `sessions` (incl. `pending_gate_json`), `agents`, `messages`, `cost_entries`, `pricing_meta`.

`db.ts`: `openDb(path)`, `migrate()`, export `getDb()`.

`sessions.ts`: implement create/get/list/update helpers mapped to shared types. Serialize `pendingGate` as JSON column.

- [ ] **Step 4: Tests PASS**

- [ ] **Step 5: Commit** `feat: add sqlite session repository`

---

### Task 3: Cost Ledger + Pricing Table

**Files:**
- Create: `apps/server/src/cost/pricing.ts`
- Create: `apps/server/src/cost/ledger.ts`
- Create: `apps/server/src/cost/pricing.test.ts`
- Create: `apps/server/src/cost/ledger.test.ts`

**Interfaces:**
- Consumes: `UsageBreakdown`
- Produces: `estimateCostUsd(usage): number | null`, `recordCost(...)`, `sumSessionCost(sessionId): { usd: number; unknown: boolean }`, `refreshPricingIfDue()`

- [ ] **Step 1: Failing tests**

```ts
import { describe, it, expect } from "vitest";
import { estimateCostUsd, loadDefaultPricing } from "./pricing";

it("prices known flash model", () => {
  loadDefaultPricing();
  const cost = estimateCostUsd({
    inputTokens: 1_000_000,
    outputTokens: 0,
    cachedTokens: 0,
    thinkingTokens: 0,
    modelVersion: "gemini-2.5-flash",
  });
  expect(cost).toBeCloseTo(0.3, 5); // align with locked table in pricing.ts comments
});

it("returns null for unknown model", () => {
  loadDefaultPricing();
  expect(
    estimateCostUsd({
      inputTokens: 10,
      outputTokens: 10,
      cachedTokens: 0,
      thinkingTokens: 0,
      modelVersion: "totally-unknown-model",
    })
  ).toBeNull();
});
```

Ledger test: `recordCost` then `sumSessionCost` aggregates; null costs set `unknown: true`.

- [ ] **Step 2: Implement**

`pricing.ts`: hardcoded Paid-Tier rates (comment source URL + date). `refreshPricingIfDue()` MVP: re-read local JSON override if present; stub TODO-hook for HTTP refresh (implement fetch against checked-in mirror file `pricing.defaults.json` — no silent fail).

`ledger.ts`: insert into `cost_entries`, sum helpers.

- [ ] **Step 3: Tests PASS + commit** `feat: add cost ledger and pricing`

---

### Task 4: Provider Interface + Mock + Gemini Adapter

**Files:**
- Create: `apps/server/src/providers/types.ts`
- Create: `apps/server/src/providers/mock.ts`
- Create: `apps/server/src/providers/gemini.ts`
- Create: `apps/server/src/providers/mock.test.ts`

**Interfaces:**
- Produces:

```ts
export interface AgentCompleteContext {
  sessionGoal: string;
  agentName: string;
  agentRole: string;
  agentFocus: string;
  topic: "project" | "brainstorm";
  recentMessages: { from: string; body: string; type: string }[];
}

export interface ProviderResult {
  text: string;
  usage: UsageBreakdown;
}

export interface LlmProvider {
  complete(ctx: AgentCompleteContext): Promise<ProviderResult>;
}
```

- [ ] **Step 1: Mock provider test** — returns text containing goal echo; usage filled

- [ ] **Step 2: Implement mock + types**

- [ ] **Step 3: Implement Gemini adapter** using `@google/genai`; map `usageMetadata` → `UsageBreakdown` (`modelVersion` from response). System instruction **must** include goal + role + focus verbatim. Recent messages as user/model turns.

- [ ] **Step 4: Manual smoke (optional):** `GEMINI_API_KEY=… npx tsx scripts/smoke-gemini.ts` — skip in CI if no key

- [ ] **Step 5: Commit** `feat: add llm provider interface and gemini adapter`

---

### Task 5: Orchestrator Engine (Turns, Gates, Limits)

**Files:**
- Create: `apps/server/src/orchestrator/context.ts`
- Create: `apps/server/src/orchestrator/templates.ts`
- Create: `apps/server/src/orchestrator/engine.ts`
- Create: `apps/server/src/orchestrator/engine.test.ts`

**Interfaces:**
- Consumes: repos, `LlmProvider`, ledger
- Produces: `startSession`, `pause`, `resume`, `stop`, `approveGate`, `rejectGate`, `tick()` (one turn), event emitter

- [ ] **Step 1: Failing tests (use Mock provider + memory db)**

1. `tick` creates message, increments turn, only one agent `speaking` then back to `waiting`
2. After `maxTurns`, status `limit_reached`, no further complete calls
3. When model returns structured gate proposal (JSON fence), status `awaiting_approval`, no auto-continue
4. `approveGate` finish → `done`
5. Context builder always puts `sessionGoal` and `agentFocus` into the object passed to provider (spy)

Gate proposal format (document in engine):

```json
{ "gate": "spawn_agent", "summary": "…", "payload": { "name": "Researcher", "role": "…", "focus": "…" } }
```

If text has no gate JSON → normal message.

- [ ] **Step 2: Implement templates** — presets `brainstorm-4`, `project-plan` returning agent defs; `suggestTeam(goal, topic)` heuristic (keyword length / topic → template)

- [ ] **Step 3: Implement engine** — single-flight mutex per session; enforce `maxAgents` on spawn approve; `continue_limits` gate when limit hit

- [ ] **Step 4: Tests PASS + commit** `feat: add orchestrator engine with gates and limits`

---

### Task 6: HTTP API + SSE

**Files:**
- Create: `apps/server/src/index.ts`
- Create: `apps/server/src/routes/sessions.ts`
- Create: `apps/server/src/routes/sessions.test.ts` (supertest or fetch against app)

**Interfaces:**
- `POST /api/sessions` body: `{ title, goal, topic, templateId?, agents?, maxTurns?, maxAgents? }`
- `GET /api/sessions/:id`
- `POST /api/sessions/:id/start|pause|resume|stop`
- `POST /api/sessions/:id/gates/:gateId/approve|reject`
- `GET /api/sessions/:id/events` SSE stream of `SessionEvent`
- `GET /api/templates`

- [ ] **Step 1: Test create session + GET returns agents**

- [ ] **Step 2: Implement routes; wire Mock provider if `LLM_PROVIDER=mock` else Gemini**

- [ ] **Step 3: SSE: subscribe to engine emitter, heartbeat comment every 15s**

- [ ] **Step 4: Commit** `feat: add session http api and sse`

---

### Task 7: Web App Shell — Start Screen + Sidebar + Cost/Turns

**Files:**
- Create: `apps/web/*` Vite React TS app
- Create: `apps/web/src/api/client.ts`
- Create: `apps/web/src/hooks/useSessionEvents.ts`
- Create: `apps/web/src/components/StartScreen.tsx`
- Create: `apps/web/src/components/Sidebar.tsx`
- Create: `apps/web/src/components/CostBar.tsx`
- Create: `apps/web/src/components/ApprovalDock.tsx`
- Create: `apps/web/src/App.tsx`
- Create: `apps/web/src/styles.css`

**Interfaces:**
- Consumes: REST + SSE from Task 6
- Layout B: sidebar avatars | main | dock

- [ ] **Step 1: Scaffold Vite app, proxy `/api` → `localhost:8787`**

- [ ] **Step 2: StartScreen** — topic toggle, goal textarea, template select, auto-suggest button, editable agent list, limits fields, Start

- [ ] **Step 3: Sidebar** — avatars with status ring; only one speaking highlighted

- [ ] **Step 4: CostBar** — `$X.XX` / `unbekannt`, `turns a/max`, Pause/Stop

- [ ] **Step 5: ApprovalDock** — shows pending gate OK/Ablehnen

- [ ] **Step 6: Manual check with `LLM_PROVIDER=mock`**

- [ ] **Step 7: Commit** `feat: add web shell with start screen and sidebar`

---

### Task 8: Graph View + Timeline View

**Files:**
- Create: `apps/web/src/components/ViewSwitch.tsx`
- Create: `apps/web/src/components/views/GraphView.tsx`
- Create: `apps/web/src/components/views/TimelineView.tsx`
- Create: stubs `KanbanView.tsx`, `DetailView.tsx` (“Demnächst”)

- [ ] **Step 1: ViewSwitch tabs Graph | Timeline | Kanban | Detail**

- [ ] **Step 2: TimelineView** — chronological messages with avatar + type label

- [ ] **Step 3: GraphView** — SVG/HTML nodes for agents; edges from recent messages (from→to or from→center); speaking node emphasized

- [ ] **Step 4: Wire into App main stage**

- [ ] **Step 5: Commit** `feat: add graph and timeline views`

---

### Task 9: End-to-End Polish + Dev UX

**Files:**
- Modify: README, `.vscode/tasks.json` (auto-start per user convention), root scripts `dev` (server+web concurrently)
- Modify: pricing defaults comment + CostBar copy
- Create: `apps/server/scripts/smoke-gemini.ts`

- [ ] **Step 1: `npm run dev` starts server+web; document URL `http://localhost:5173` and API `8787`**

- [ ] **Step 2: README** — BYOK-Abweichung kurz, `.env`, Mock-Mode, Limits

- [ ] **Step 3: Verify checklist against spec §2 / §11**

  - [ ] Templates + auto suggest + edit before start  
  - [ ] Gates spawn/focus/finish  
  - [ ] maxTurns / maxAgents  
  - [ ] Cost after each turn  
  - [ ] Pause/Stop/Resume  
  - [ ] Reload restores `awaiting_approval`  
  - [ ] One speaking avatar  

- [ ] **Step 4: Commit** `docs: add readme and dev scripts`

---

## Spec Coverage Self-Check

| Spec-Anforderung | Task |
|------------------|------|
| Themen project/brainstorm | 1, 5, 7 |
| Vorlagen + Auto-Vorschlag | 5, 7 |
| Gemini + Provider-Interface | 4 |
| Autopilot + Pause/Stop + Gates | 5, 6, 7 |
| maxTurns / maxAgents | 5, 7 |
| Layout B + Avatare + ein Sprecher | 7, 8 |
| Graph + Timeline; Kanban/Detail Stub | 8 |
| SQLite | 2 |
| Kosten usageMetadata + Preistabelle + unknown | 3, 4, 7 |
| Ziel+Rolle fest pro Call | 4, 5 |
| Gate ewig wartend | 5, 6 |
| BYOK-Abweichung dokumentiert | 9 |
| Streaming später | Global / Task 4 (kein stream) |
| Neues Projektverzeichnis | Task 1 |

## Placeholder Scan

Keine TBD-Schritte; Pricing-Refresh MVP = lokale Mirror-Datei + Defaults (HTTP-Live-Scrape von Google-HTML bewusst nicht als Fragile Dependency — Mirror aktualisierbar).

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-08-21-agent-circle-mvp.md`.

**Zwei Ausführungsoptionen:**

1. **Subagent-Driven (empfohlen)** — frischer Subagent pro Task, Review dazwischen  
2. **Inline Execution** — Tasks in dieser Session mit executing-plans und Checkpoints  

**Welche Variante?** Zusätzlich: Soll ich die freigegebene Spec + Plan jetzt committen?
