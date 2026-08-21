# Multi-Agent Orchestrator — Design Spec

**Datum:** 2026-08-21  
**Status:** Freigegeben (Rev. 2)  
**MVP-Name (Arbeitstitel):** Agent Circle  
**Umsetzung:** Neues lokales Web-Projekt (nicht der bestehende Formline-Mock in diesem Repo)

## 1. Ziel

Eine kinderleicht bedienbare lokale Web-App, in der mehrere KI-Agenten zu einem Ziel brainstormen, sich gegenseitig prüfen, verbessern und (mit Nutzerfreigabe) selbst organisieren. Der Nutzer behält absolute Hoheit (Pause/Stop jederzeit; Freigabe bei kritischen Schritten).

## 2. MVP-Scope

### Drin

- Themenfelder: **Aufgabe/Projekt** und **kreatives Brainstorming**
- Session-Start: **Vorlagen + Auto-Vorschlag**, vor Start immer editierbar
- Backend: **Gemini API** hinter austauschbarem Provider-Interface
- Steuerung: **Autopilot** + globale **Pause/Stop**; Freigabe-Gates für Spawn, Fokuswechsel, Endantwort
- **Harte Sicherheitslimits:** max. Turns pro Session + max. Agenten (siehe §6.1)
- UI: Layout **Agenten-Sidebar + Hauptbühne**; Agenten als **Avatare**
- Views umschaltbar: **Graph** und **Timeline** vollständig; Umschalter-Gerüst für Kanban/Detail
- Lokale Persistenz von Sessions (**SQLite**)
- **Live-Kostenanzeige** aus Google-Nutzungsdaten (siehe §7)

### Später (explizit nicht MVP)

- Weitere Themenfelder in der App anlegen
- Kanban-View und dauerhafter Detail-Split voll ausbauen
- Hybrid / Cursor SDK als Provider
- Token-**Streaming** (UI „tippt live“); MVP liefert komplette Antworten
- Foto-/Custom-Avatare
- Cloud-Hosting
- Cloud-Billing-Monatsabgleich

## 3. Architektur

```
┌─────────────────┐     WebSocket/SSE      ┌──────────────────────┐
│  UI (Vite/React)│◄──────────────────────►│ Orchestrator (Node)  │
│  Views, Gates,  │                        │ Session, Queue,      │
│  Kosten-Anzeige │                        │ Gates, Cost Ledger   │
└─────────────────┘                        └──────────┬───────────┘
                                                      │
                                           Provider Interface
                                                      │
                                           ┌──────────▼───────────┐
                                           │ GeminiProvider (MVP) │
                                           │ (später Cursor/…)    │
                                           └──────────────────────┘
```

### 3.1 Bewusste Abweichung vom BYOK-/No-Backend-Muster

Andere Tools (Song Ideas Generator, SongMash, Suno Mastermind) nutzen bewusst **BYOK im Browser / kein eigener Backend-Prozess**.

**Agent Circle weicht davon bewusst ab:** Multi-Agent-Orchestrierung braucht einen langlebigen Prozess (Queue, Gates, Turn-Limits, Cost-Ledger, Persistenz unter Concurrent-Writes). Der Gemini-Key liegt deshalb **nur serverseitig** (`.env` / lokale Config des Orchestrators), nie im Browser-Bundle.

Das ist keine Inkonsistenz, sondern eine Designentscheidung: Orchestrierung > reiner Client-Call. Später kann der Key weiterhin „Bring your own“ sein — nur über die **lokale Server-Config**, nicht über `localStorage` im Frontend.

### 3.2 Weitere Architekturregeln

- Session-State + Transcripts + Cost-Ledger: **SQLite** (kein JSON-File-Store im MVP).
- Provider-Interface MVP: `complete(agentContext) → { text, usage }` (nicht-streaming). Streaming ist Post-MVP; UI-Status „spricht“ markiert den **einen** aktiven Zug bis die komplette Antwort da ist.
- Provider austauschbar für späteren Hybrid/Cursor ohne UI-Neuschrieb.

## 4. Kernkonzepte

| Konzept | Bedeutung |
|--------|-----------|
| Session | Ziel, Themenfeld, Team, Status (`running` / `paused` / `awaiting_approval` / `done` / `error` / `limit_reached`) |
| Agent | id, Name, Avatar, Rolle/Fokus, Status; Fokuswechsel nur nach Freigabe |
| Message | from, to (`agent` \| `broadcast`), type (`idea` \| `critique` \| `question` \| `decision` \| `system`), body, ts |
| Gate | `spawn_agent`, `focus_change`, `finish` — Session wartet auf OK/Ablehnen |
| Template | Vorgefertigte Teams; Auto-Vorschlag aus Zieltext, editierbar |
| Limits | `maxTurns`, `maxAgents`, Cost Soft/Hard — konfigurierbar, mit Defaults |

Dynamische Rollen: Start mit Rollen-Bausteinen; Agenten dürfen Fokuswechsel **vorschlagen**, Ausführung nur nach Gate.

## 5. UI

- **Layout B:** linke Sidebar = Team als Avatare (Status: spricht / wartet / Fehler / Gate); Mitte = aktive View; unten oder als Dock = Freigabe-Leiste.
- **View-Umschalter:** Graph | Timeline | Kanban (Stub) | Detail (Stub).
- Graph: Avatar-Knoten, Kanten = Nachrichtenfluss (Live).
- Timeline: chronologisches Gesprächsprotokoll.
- Chrome: Session-Titel, Status, Pause, Stop, **laufende Kosten**, Turn-Zähler (`aktuell / max`).

### 5.1 Avatar-Klarheit

Pro Session ist höchstens **ein** Agent im Status `speaking` (der aktuelle Orchestrator-Zug). Alle anderen sind `waiting` / `error` / Gate-bezogen. Kein paralleles „alle tippen“ im Graph — verhindert visuelles Chaos.

Bedienung: wenige Primäraktionen — Start, Pause, Stop, Freigabe OK/Ablehnen. Kein Dashboard-Wust.

## 6. Orchestrierungsablauf

1. Nutzer wählt Vorlage/Auto-Team, editiert Limits bei Bedarf, startet.
2. Orchestrator wählt nächsten Agenten (vorlagenabhängig: Moderator-gesteuert oder Round-Robin). **Nur ein Zug gleichzeitig.**
3. **Jeder** Provider-Call enthält im System-/Instruktionskontext fest: **Session-Ziel** + **Rolle/Fokus dieses Agenten** (nicht nur aus dem Nachrichtenfenster abgeleitet). Zusätzlich: letzte N Nachrichten als Kurzkontext. Das Ziel darf nicht „wegoptimiert“ werden, wenn das Fenster volläuft.
4. Provider-Aufruf (`complete`) → Message in Queue → Event an UI (ein Avatar „spricht“, Graph-Update, Cost-Update, Turn++).
5. Vorschläge mit Gate-Typ → `awaiting_approval`; nach OK ausführen, nach Ablehnen verwerfen und fortsetzen.
6. Pause friert Queue; Resume am gleichen Punkt. Stop beendet Lauf, Session bleibt ladbar.

Selbsthilfe: Agenten klären offene Punkte untereinander; Nutzer wird nur bei Gates oder manuellem Eingriff gebraucht.

### 6.1 Harte Sicherheitslimits (Pflicht)

Zusätzlich zu Soft-/Hard-**Cost**-Limits:

| Limit | Default (MVP) | Bei Erreichen |
|-------|---------------|---------------|
| `maxTurns` | z. B. 40 | Session → `limit_reached` / Pause; kein weiterer autonomer Zug ohne explizite Nutzer-Freigabe „weiter (+N Turns)“ |
| `maxAgents` | z. B. 8 | Spawn-Gate automatisch abgelehnt bzw. gar nicht anbietbar, bis Nutzer Limit anhebt |

Verhindert Endlos-Rückfrage-Loops, bevor spürbar Geld verbrannt ist. Limits sind vor Session-Start und (mit Pause) anpassbar.

### 6.2 Gate-Verhalten über Zeit

- Kein Auto-OK und kein Auto-Ablehnen.
- Session bleibt beliebig lange in `awaiting_approval` (Tage ok) — Persistenz hält den Stand.
- UI: Gate-Banner bleibt sichtbar; optional dezente Erinnerung nach konfigurierbarer Idle-Zeit (z. B. Browser-Notification / Badge) — **rein optional**, ändert den Status nicht.
- Nach Reload: Gate wieder anzeigen, Session weiter `awaiting_approval`.

## 7. Kosten (Google, permanent)

Google liefert **keine Echtzeit-Dollar** pro Request in der Developer API. Reale Zuordnung läuft so:

### Live (MVP, permanent nach jedem Zug)

1. Jede Gemini-Antwort: `usageMetadata` speichern (input / output / cached / thinking Tokens, `modelVersion`).
2. Kosten = Tokens × **offizielle Gemini-Preistabelle** (Paid-Tier), keyed auf `modelVersion`.
3. Ledger pro Session und kumuliert; UI aktualisiert **nach jedem Agenten-Zug**.
4. Preistabelle: lokal versioniert + **periodischer Refresh** von Googles Pricing-Quelle (App-Start + konfigurierbares Intervall), damit Preise nicht veralten.
5. Unbekanntes Modell: Zug zählen, Kosten als „unbekannt“ markieren, Nutzer warnen — nicht still 0€.

### Abgleich (optional Phase 2)

- Google Cloud Billing Reports können **bis >24h verzögert** sein.
- Später optional: Billing-API/Export zum Monatsabgleich gegen das Ledger (nicht als Live-Anzeige).

### UI / Kontrolle

- Permanente Anzeige: Session-Kosten + Token-Breakdown (kurz) + Turn-Zähler.
- Soft-Limit (Warnung) und Hard-Limit (Pause + Freigabe „weiter“) konfigurierbar — parallel zu `maxTurns` / `maxAgents`.
- Kein Weiterlaufen bei Provider-Fehler ohne sichtbaren Kosten-/Fehlerzustand.

## 8. Fehlerbehandlung

- Timeout/API-Fehler: Zug abbrechen, Agent `error`, Session `paused`, Retry-Aktion sichtbar.
- Gate: siehe §6.2 (ewig wartend erlaubt, kein Auto-OK).
- Limit erreicht: Status `limit_reached`, klare UI-Aktion „Limit erhöhen & weiter“ oder Session beenden.
- Persistenz: speichern nach jeder Message/Gate/Cost-Buchung; Reload stellt Stand wieder her.

## 9. Tech-Stack (MVP)

- UI: Vite + React + TypeScript
- Orchestrator: Node + TypeScript
- Transport: SSE oder WebSocket für Live-Events
- Gemini: offizielles Google GenAI SDK
- Store: **SQLite** (Pflicht im MVP)

Neues Repo/Projektverzeichnis; dieser Spec-Pfad dient der Spezifikation.

## 10. Nicht-Ziele (YAGNI)

- Multi-User / Accounts / Cloud-Deploy
- Beliebige Tool-Execution der Agenten auf dem System ohne Gate
- Vollautomatisches Spawnen ohne Freigabe
- Pixelgenaue Billing-Identität mit Cloud-Invoice in Echtzeit
- Token-Streaming im MVP
- BYOK-Key im Browser (bewusst verworfen, siehe §3.1)

## 11. Erfolgskriterien

- Nutzer startet in unter 1 Minute eine Brainstorm- oder Aufgaben-Session.
- Team-Kommunikation ist in Graph und Timeline verständlich; klarer aktiver Sprecher.
- Pause/Stop, Gates und Turn-/Agenten-Limits funktionieren zuverlässig.
- Kosten pro Session sind nach jedem Zug sichtbar und nachvollziehbar aus Google-Usage + Preistabelle.
- Provider-Interface erlaubt späteren Wechsel zu Hybrid/Cursor ohne UI-Neuschrieb.
- Abweichung vom BYOK-Muster ist dokumentiert und begründet.
