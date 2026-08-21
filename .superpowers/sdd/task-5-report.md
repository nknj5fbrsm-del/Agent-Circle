# Task 5 Report: Orchestrator Engine (Turns, Gates, Limits)

**Status:** DONE  
**Branch:** feat/mvp  
**Commit:** feat: add orchestrator engine with gates and limits

## Deliverables

- `apps/server/src/orchestrator/context.ts` — stable provider context with goal, role, focus, and recent messages.
- `apps/server/src/orchestrator/templates.ts` — `brainstorm-4`, `project-plan`, and heuristic `suggestTeam`.
- `apps/server/src/orchestrator/engine.ts` — session controls, per-session mutex, round-robin turns, gates, limits, costs, and events.
- `apps/server/src/orchestrator/engine.test.ts` — the five acceptance scenarios from the brief.
- `apps/server/src/repos/sessions.ts` — minimal message, agent-status, spawn, focus, and turn-limit helpers.

## TDD Cycle

1. **RED:** The five acceptance tests failed because `./engine` did not exist.
2. **GREEN:** Implemented context, templates, engine, and minimal repository helpers.
3. **VERIFY:** `npm test` passed all 15 tests across 7 files; edited files have no IDE lint errors.

## Acceptance Results

1. `tick` persists one message, increments the turn, and restores the sole speaker to `waiting`.
2. Reaching `maxTurns` sets `limit_reached` and blocks further provider calls.
3. Fenced gate JSON creates a pending gate and pauses at `awaiting_approval`.
4. Approving a `finish` gate clears it and marks the session `done`.
5. Provider context always contains `sessionGoal` and the selected `agentFocus`.

## Implementation Notes

- Raw and fenced gate JSON support all four gate kinds.
- Limit exhaustion creates a `continue_limits` gate while preserving `limit_reached`.
- Spawn approval rejects teams already at `maxAgents`; successful spawn and focus changes emit agent events.
- `events` emits `SessionEvent` values on the `"event"` channel for Task 6 SSE wiring.
- Defaults exported by the engine are `maxTurns=40` and `maxAgents=8`.

## Concerns

- The repository has no TypeScript compiler or typecheck script configured; validation is Vitest plus IDE diagnostics.
- The brief defines five acceptance tests only; mutex contention and non-finish gate execution are implemented but do not have dedicated scenarios yet.

## Review Remediation

- Pending approval gates now block start, resume, and provider ticks.
- Gate payloads are validated by kind; invalid proposals remain normal messages.
- Spawn approvals at `maxAgents` auto-reject and resume without leaving a blocking gate.
- Provider failures pause the session while preserving the agent error status for retry.
- Provider context includes agent ids, and Gemini documents all gate JSON payloads.
- Added coverage for pending gates, max-agent rejection, limit continuation, rejection resume, focus changes, context ids, Gemini instructions, and team suggestions.

## Review Verification

- Targeted orchestrator/provider suite: 5 files, 16 tests passed.
- Full `npm test`: 10 files, 25 tests passed.
- IDE diagnostics: no linter errors in edited files.

## Gate Pause/Resume Fix

- `pause()` is now a no-op while `pendingGate` or `awaiting_approval` is active, so approval state is not overwritten.
- `resume()` still refuses via `assertNoPendingGate` and leaves the gate intact.
- Added test: pause during pending gate preserves `awaiting_approval`; resume does not clear gate.
- Engine suite: 1 file, 12 tests passed.
