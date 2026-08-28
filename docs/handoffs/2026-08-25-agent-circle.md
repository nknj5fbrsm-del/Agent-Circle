# Handoff: Agent Circle

**Datum:** 2026-08-25  
**Projekt:** Multi-Agent-Orchestrator (React/Vite + Node/SQLite/Gemini)  
**Pfad:** `/Users/nilspocklitz/Desktop/Cursor Projekte/agent-circle`  
**Chat-Kontext:** [Agent Circle Session](3daad841-862b-4aa0-a74a-493d7a67fba8)

---

## 1. Was die App tut

Lokale Web-App: Nutzer startet eine Session mit Ziel + Agententeam. Agenten arbeiten nacheinander (Round-Robin), schreiben ggf. an ein gemeinsames Markdown-Ergebnis, brauchen Freigabe für kritische Gates. Nutzer kann pausieren, stoppen, antworten, revidieren.

- API: `http://localhost:8787`
- Web: `http://localhost:5173`
- Start: `npm run dev` (oder Workspace-Tasks)

---

## 2. Architektur (kurz)

| Schicht | Ort |
|--------|-----|
| Shared Types | `packages/shared/src/types.ts` |
| Orchestrator | `apps/server/src/orchestrator/` |
| LLM | `apps/server/src/providers/gemini.ts` (+ mock) |
| Persistenz | SQLite `apps/server/src/repos/sessions.ts` |
| UI | `apps/web/src/` |

Jeder Zug: Engine wählt Agent → `buildContext` → Provider `complete` → Message/Result/Gate → Events per SSE.

---

## 3. Templates & Rollen (wichtig für Dummies)

**Vorlagen** in `apps/server/src/orchestrator/templates.ts`: Songwriting, Roman, App/Software, Entscheidung, Deep Dive, Launch, Brainstorm-4, Projektplan.

Agent = `name` + `role` + `focus` (gespeichert in DB). Pro Zug landet das im System-Prompt als „You are … / Your role / Your focus“.

### Spezialfälle Song & App

Nur wenn im Team diese **exakten Namen** stehen:

- **`Suno Prompt`** → `resultFormat: "suno"` + Phasenprozess (`suno-prompt.ts`)
- **`Spec-Monteur`** → `resultFormat: "app"` + Phasenprozess (`app-software-process.ts`)

Dann: Briefing → Jam → Decision → Fragmente → Montage → Review (+ Revision). Nur der Monteur schreibt finales Ergebnis und darf `finish`. Andere Templates: **kein** Stufenplan, nur role/focus.

**Warum oft Song/App erwähnt:** Dort sind die Spielregeln enger, nicht weil nur die „zählen“.

---

## 4. Features, die in dieser Session gebaut wurden

### A) Revision in derselben Session

- UI: Button **Revision** bei `done` / `limit_reached` / `error` (`CostBar` + `RevisionDialog`)
- API: `POST /api/sessions/:id/revise` `{ brief, extraTurns }` (Default Extra-Züge 15, Range 5–50)
- Speichert `revisionBrief` + `revisionAnchorTurn`, erhöht `maxTurns`, Status → `running`
- App/Suno: Phase `revision` (erst Kritik-Runde, dann Montage/Finish)
- Dateien: Engine `revise()`, `sessions.ts` Start/Clear Revision, Prozesse + `finish-guard`

### B) Nutzer im Team (`ask_user`)

- Neues Gate `ask_user` (alle Templates, Prompt-Regel in `gemini.ts`)
- Session pausiert → `ApprovalDock` mit Frage + Textfeld → Antwort als Message-Typ `user`
- Ablehnen = „Überspringen“ + Systemhinweis
- Antwort landet in `recentMessages` als „Nutzer“

### C) Team vorschlagen per Gemini

- `GET /api/templates/suggest` → `suggestTeamWithLlm` (`suggest-team.ts`)
- Bei `LLM_PROVIDER=gemini`: Call wählt **Template** + schärft **focus**-Texte
- Agentennamen bleiben fest; bei Mock/Fehler: Keyword-Heuristik
- Brainstorm-Fallback Heuristik: jetzt `brainstorm-4` (nicht mehr Songwriting)
- UI: Button „Team wird vorgeschlagen…“

**Offene Produktentscheidung (Nutzer-Feedback):**  
Aktuell = Template + Fokus. Nutzer will eher **frei erfundenes Team** (passende Agenten von der KI). Noch **nicht** umgesetzt.

---

## 5. Frühere relevante Basis

- Songwriting-Team + Suno-Montage; App-Team mit Nutzer:in/UX/Spec-Monteur
- Finish-Guards, robustes JSON-Parsing (`finish-guard.ts`, `json-parse.ts`)
- Timeline pro Zug; ResultView Kopieren/Download
- Default ~30 Züge; Kritik-Pflicht in strukturierten Phasen

---

## 6. Offene Themen / nächste sinnvolle Schritte

1. **Freies KI-Team** statt nur Template-Auswahl (Nutzerwunsch) — mit Guardrails (3–8 Agenten); optional Song/App-Template erzwingen wenn Ziel passt.
2. **Engere Regeln für andere Templates?** Empfehlung: ja für Entscheidung/Projektplan/Launch/Roman; Brainstorm eher lose. Noch nicht gebaut.
3. Git: viele Änderungen oft **uncommittet** — nur committen wenn Nutzer das explizit will.
4. Manuelles Editieren des Ergebnis-Markdowns (früher diskutiert, nicht gebaut; Revision deckt Agenten-Nacharbeit ab).

---

## 7. Wichtige Dateien

| Thema | Dateien |
|------|---------|
| Templates / Heuristik | `orchestrator/templates.ts` |
| KI-Teamvorschlag | `orchestrator/suggest-team.ts` |
| Suno-Prozess | `orchestrator/suno-prompt.ts` |
| App-Prozess | `orchestrator/app-software-process.ts` |
| Engine / Gates / Revision | `orchestrator/engine.ts` |
| Finish | `orchestrator/finish-guard.ts` |
| Kontext | `orchestrator/context.ts` |
| Prompts | `providers/gemini.ts` |
| Routes | `routes/sessions.ts` |
| UI Start / Gates / Revision | `StartScreen.tsx`, `ApprovalDock.tsx`, `RevisionDialog.tsx`, `CostBar.tsx`, `App.tsx` |
| Types | `packages/shared/src/types.ts` (`ask_user`, `user`, revision-Felder) |

---

## 8. Tests & Betrieb

- `npm test` — zuletzt ~100 Tests grün
- Env: `LLM_PROVIDER=gemini` + `GEMINI_API_KEY` für echte Calls; sonst Mock (Teamvorschlag = Heuristik)

---

## 9. Produktverständnis (für nächste Agenten)

- Nutzer denkt in **einfachen Begriffen**: Team am Tisch, Rollen, Ergebnis nacharbeiten, Fragen an mich.
- Song/App-Sonderlogik bei Erklärungen **nicht überbetonen**, außer es geht um Endprodukt/Montage.
- Nächste große Produktfrage: **freies Team vom KI-Call** vs. Template-Katalog.
- Handoffs zukünftig als `.md` unter `docs/handoffs/YYYY-MM-DD-<kurzthema>.md` ablegen.

---

## Kurzstatus

App lauffähig mit Revision, Nutzerfragen, Template+Fokus-KI-Vorschlag. Offen: freies Team-Kreieren und ggf. Stufenpläne für weitere Vorlagen.
