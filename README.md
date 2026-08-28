# Agent Circle

Multi-Agent-Orchestrator mit Vite/React-UI und Node-Backend (SQLite, SSE, Gates).

## Schnellstart

```bash
npm install
cp .env.example .env
npm run dev
```

| Dienst | URL |
|--------|-----|
| Web-UI | http://localhost:5173 |
| API | http://localhost:8787 |

`npm run dev:open` startet zusätzlich den Browser. Im Cursor-Workspace öffnet sich der Dev-Stack automatisch (`.vscode/tasks.json`).

## BYOK-Abweichung

Andere Projekte (Song Ideas, SongMash, Suno Mastermind) nutzen **BYOK im Browser** ohne eigenes Backend.

Agent Circle weicht bewusst ab: Orchestrierung (Queue, Gates, Turn-Limits, Cost-Ledger, SQLite) braucht einen langlebigen Server-Prozess. Der Gemini-Key liegt **nur serverseitig** in `.env`, nie im Frontend-Bundle. BYOK bleibt möglich — über die lokale Server-Config, nicht über `localStorage`.

## Umgebung (`.env`)

Kopiere `.env.example` nach `.env` im Repo-Root (wird vom Server via `dotenv` geladen):

| Variable | Beschreibung |
|----------|--------------|
| `LLM_PROVIDER` | `mock` (Standard, keine API-Kosten) oder `gemini` |
| `GEMINI_API_KEY` | Nur bei `gemini` erforderlich |
| `GEMINI_MODEL` | Standard: `gemini-3.1-flash-lite` (günstig, für neue Keys verfügbar). Teurer: `gemini-3.6-flash`. `gemini-2.5-flash*` oft gesperrt. |
| `PORT` | API-Port (Standard: `8787`) |
| `HOST` | Bind-Adresse (`127.0.0.1` lokal, `0.0.0.0` online) |
| `ACCESS_TOKEN` | Optional — Zugangscode für API/UI (online empfohlen) |
| `DB_PATH` | Lokale libSQL-Datei (Standard: `agent-circle.db`) |
| `TURSO_DATABASE_URL` | Turso/libSQL-URL für Vercel/Production |
| `TURSO_AUTH_TOKEN` | Turso-Auth-Token |

### Online (Smartphone, privat)

- **Vercel (empfohlen):** [docs/deploy-vercel.md](docs/deploy-vercel.md) — UI + API auf Vercel, Turso-DB
- **Docker/Railway (Alternative):** [docs/deploy-online.md](docs/deploy-online.md)

### Mock-Mode

```bash
LLM_PROVIDER=mock npm run dev
```

Der Mock-Provider liefert deterministische Antworten inkl. Gate-Payloads — ideal für UI- und Gate-Tests ohne API-Key.

## Limits

| Limit | UI-Default | Server-Fallback |
|-------|------------|-----------------|
| `maxTurns` | 40 | 40 |
| `maxAgents` | 8 | 8 |
| Soft-Kosten | $0.50 | $0.50 |
| Hard-Kosten | $2.00 | $2.00 |

Kosten werden nach jedem Turn aus `usageMetadata` berechnet; unbekannte Modelle → „Kosten unbekannt“.

## Gemini Smoke-Test

Prüft die Provider-Anbindung (überspringt ohne Key):

```bash
npm run smoke:gemini -w @agent-circle/server
```

Skript: `apps/server/scripts/smoke-gemini.ts`

## Tests

```bash
npm test
```
