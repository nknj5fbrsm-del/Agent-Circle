# Online stellen (privat, Smartphone)

Agent Circle läuft als **ein Container** (API + UI + SQLite auf Volume).

## 1. Zugangscode erzeugen

```bash
openssl rand -hex 24
```

Diesen Wert als `ACCESS_TOKEN` speichern — nur du kennst ihn.

## 2. Railway (empfohlen)

1. https://railway.com → **New Project** → **Deploy from GitHub**
2. Repo: `nknj5fbrsm-del/Agent-Circle`, Branch `feat/mvp`
3. **Volume** anhängen: Mount `/data` (für SQLite)
4. **Variables** setzen:

| Variable | Wert |
|----------|------|
| `LLM_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | dein Google-Key |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `ACCESS_TOKEN` | dein Zugangscode |
| `HOST` | `0.0.0.0` |
| `PORT` | `${{PORT}}` (Railway setzt das) |
| `DB_PATH` | `/data/agent-circle.db` |

5. Deploy abwarten → **Settings → Networking → Generate Domain**
6. Auf dem Smartphone öffnen, Zugangscode eingeben (oder einmalig `https://DEINE-URL/?token=DEIN_CODE`)

## 3. Repo privat (optional)

GitHub → Settings → Danger zone → **Change visibility** → Private  
(Code bleibt online, App ist trotzdem per URL + Token geschützt.)

## 4. Lokal testen (Production-Build)

```bash
npm run build
ACCESS_TOKEN=test HOST=0.0.0.0 npm run start:prod
# http://localhost:8787
```

## Kosten

- Railway Hobby ~$5/Monat inkl. Guthaben
- Gemini API separat (mit Lite-Modell günstig)
