# Online stellen (Vercel + Turso)

Agent Circle auf **Vercel** (UI + API) mit **Turso** (SQLite in der Cloud).

## 1. Turso-Datenbank

```bash
# Turso CLI: https://docs.turso.tech/cli
turso db create agent-circle
turso db show agent-circle --url
turso db tokens create agent-circle
```

Notiere `TURSO_DATABASE_URL` und `TURSO_AUTH_TOKEN`.

## 2. Zugangscode (optional, empfohlen)

```bash
openssl rand -hex 24
```

→ `ACCESS_TOKEN` in Vercel.

## 3. Vercel-Projekt

1. https://vercel.com → **Import** → GitHub-Repo `Agent-Circle`, Branch `feat/mvp`
2. Framework: **Other** (wird via `vercel.json` gesteuert)
3. **Environment Variables**:

| Variable | Wert |
|----------|------|
| `LLM_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | dein Google-Key |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `TURSO_DATABASE_URL` | `libsql://…` |
| `TURSO_AUTH_TOKEN` | Turso-Token |
| `ACCESS_TOKEN` | dein Zugangscode (optional) |

4. Deploy → Domain öffnen → Zugangscode eingeben (oder `?token=…`)

## 4. Lokal mit Turso (optional)

```bash
cp .env.example .env
# TURSO_DATABASE_URL + TURSO_AUTH_TOKEN eintragen
npm run dev
```

Ohne Turso-Variablen nutzt der Server lokal `file:agent-circle.db`.

## Kosten

- **Vercel Hobby**: oft $0 für persönliche Nutzung
- **Turso**: Free-Tier für kleine DBs
- **Gemini API**: separat (Lite-Modell günstig)

## Hinweis

Die Live-UI nutzt **Polling** statt SSE — gleiche Funktion, serverless-tauglich.
