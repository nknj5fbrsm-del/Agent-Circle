import type {
  Agent,
  Message,
  PendingGate,
  Session,
  SessionEvent,
  SessionStatus,
} from "@agent-circle/shared";
import { useCallback, useEffect, useState } from "react";
import {
  api,
  type CreateSessionInput,
  type SessionCostSummary,
  type TeamTemplate,
} from "./api/client";
import { ApprovalDock } from "./components/ApprovalDock";
import { CostBar } from "./components/CostBar";
import { Sidebar } from "./components/Sidebar";
import { StartScreen } from "./components/StartScreen";
import { ViewSwitch, type SessionView } from "./components/ViewSwitch";
import { DetailView } from "./components/views/DetailView";
import { GraphView } from "./components/views/GraphView";
import { KanbanView } from "./components/views/KanbanView";
import { TimelineView } from "./components/views/TimelineView";
import { useSessionEvents } from "./hooks/useSessionEvents";

const sessionStatusLabels: Record<SessionStatus, string> = {
  running: "Läuft",
  paused: "Pausiert",
  awaiting_approval: "Freigabe ausstehend",
  done: "Abgeschlossen",
  error: "Fehler",
  limit_reached: "Limit erreicht",
};

const SESSION_STORAGE_KEY = "agent-circle.session-id";

export default function App() {
  const [templates, setTemplates] = useState<TeamTemplate[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeView, setActiveView] = useState<SessionView>("graph");
  const [cost, setCost] = useState<SessionCostSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.templates().then(setTemplates).catch((reason: Error) => setError(reason.message));
  }, []);

  useEffect(() => {
    const sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!sessionId) {
      setRestoring(false);
      return;
    }
    Promise.all([
      api.session(sessionId),
      api.sessionCost(sessionId),
      api.sessionMessages(sessionId),
    ])
      .then(([payload, restoredCost, restoredMessages]) => {
        setSession(payload.session);
        setAgents(payload.agents);
        setCost(restoredCost);
        setMessages(restoredMessages);
      })
      .catch((reason: Error) => {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        setError(reason.message);
      })
      .finally(() => setRestoring(false));
  }, []);

  useEffect(() => {
    if (session?.id) {
      localStorage.setItem(SESSION_STORAGE_KEY, session.id);
    }
  }, [session?.id]);

  const handleEvent = useCallback((event: SessionEvent) => {
    if (event.type === "session_updated") {
      setSession(event.payload as Session);
    } else if (event.type === "agent_updated") {
      const updated = event.payload as Agent;
      setAgents((current) =>
        current.map((agent) => (agent.id === updated.id ? updated : agent))
      );
    } else if (event.type === "gate_pending") {
      const gate = event.payload as PendingGate;
      setSession((current) =>
        current ? { ...current, status: "awaiting_approval", pendingGate: gate } : current
      );
    } else if (event.type === "cost_updated") {
      const entry = event.payload as { sessionId: string };
      api.sessionCost(entry.sessionId).then(setCost).catch(() => undefined);
    } else if (event.type === "message_created") {
      const message = event.payload as Message;
      setMessages((current) =>
        current.some((item) => item.id === message.id) ? current : [...current, message]
      );
    } else if (event.type === "error") {
      const payload = event.payload as { message?: string } | string;
      setError(typeof payload === "string" ? payload : payload.message ?? "Sessionfehler");
    }
  }, []);

  useSessionEvents(session?.id ?? null, handleEvent);

  useEffect(() => {
    if (!session?.id) return;
    api.sessionCost(session.id).then(setCost).catch(() => setCost(null));
    api.sessionMessages(session.id).then(setMessages).catch(() => setMessages([]));
  }, [session?.id]);

  const startSession = async (input: CreateSessionInput) => {
    setBusy(true);
    setError(null);
    try {
      const created = await api.createSession(input);
      setSession(created.session);
      setAgents(created.agents);
      setMessages([]);
      setActiveView("graph");
      setSession(await api.action(created.session.id, "start"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Session konnte nicht starten");
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (action: "pause" | "resume" | "stop") => {
    if (!session) return;
    setError(null);
    try {
      setSession(await api.action(session.id, action));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Aktion fehlgeschlagen");
    }
  };

  const decideGate = async (decision: "approve" | "reject") => {
    if (!session?.pendingGate) return;
    setBusy(true);
    try {
      setSession(await api.decideGate(session.id, session.pendingGate.id, decision));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Freigabe fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    if (restoring) return null;
    return (
      <StartScreen
        templates={templates}
        loading={busy}
        error={error}
        onStart={startSession}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar agents={agents} gate={session.pendingGate} />
      <section className="workspace">
        <header className="workspace-header">
          <div>
            <span className="eyebrow">Live-Sitzung · {session.topic === "project" ? "Projekt" : "Brainstorm"}</span>
            <h1>{session.title}</h1>
          </div>
          <div className={`session-status status-${session.status}`}>
            <i />{sessionStatusLabels[session.status]}
          </div>
        </header>
        <main className="stage">
          <div className="stage-grid" aria-hidden="true" />
          <div className="stage-content">
            <ViewSwitch active={activeView} onChange={setActiveView} />
            <div className="stage-panel" role="tabpanel">
              {activeView === "graph" && <GraphView agents={agents} messages={messages} />}
              {activeView === "timeline" && <TimelineView agents={agents} messages={messages} />}
              {activeView === "kanban" && <KanbanView />}
              {activeView === "detail" && <DetailView />}
            </div>
          </div>
        </main>
        {error && <div className="shell-error" role="alert">{error}</div>}
        <ApprovalDock gate={session.pendingGate} onDecision={decideGate} busy={busy} />
        <CostBar
          costUsd={cost?.unknown ? null : (cost?.usd ?? null)}
          tokens={{
            input: cost?.tokens.input ?? 0,
            output: cost?.tokens.output ?? 0,
          }}
          softCostUsd={session.softCostUsd}
          hardCostUsd={session.hardCostUsd}
          turnCount={session.turnCount}
          maxTurns={session.maxTurns}
          status={session.status}
          onPause={() => void runAction("pause")}
          onResume={() => void runAction("resume")}
          onStop={() => void runAction("stop")}
        />
      </section>
    </div>
  );
}
