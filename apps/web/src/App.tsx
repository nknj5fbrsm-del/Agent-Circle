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
import { authHeaders, captureTokenFromUrl } from "./auth";
import { AccessGate } from "./components/AccessGate";
import { ApprovalDock } from "./components/ApprovalDock";
import { CostBar } from "./components/CostBar";
import { RevisionDialog } from "./components/RevisionDialog";
import { Sidebar } from "./components/Sidebar";
import { StartScreen } from "./components/StartScreen";
import { ViewSwitch, type SessionView } from "./components/ViewSwitch";
import { ResultView } from "./components/views/ResultView";
import { DetailView } from "./components/views/DetailView";
import { GraphView } from "./components/views/GraphView";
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

type AccessState = "checking" | "locked" | "open";

export default function App() {
  const [access, setAccess] = useState<AccessState>("checking");
  const [templates, setTemplates] = useState<TeamTemplate[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeView, setActiveView] = useState<SessionView>("result");
  const [cost, setCost] = useState<SessionCostSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revisionOpen, setRevisionOpen] = useState(false);

  const refreshSessions = useCallback(() => {
    api.sessions().then(setSessions).catch((reason: Error) => setError(reason.message));
  }, []);

  useEffect(() => {
    captureTokenFromUrl();
    void (async () => {
      try {
        const health = (await fetch("/api/health").then((response) => response.json())) as {
          auth?: boolean;
        };
        if (!health.auth) {
          setAccess("open");
          return;
        }
        const response = await fetch("/api/templates", { headers: authHeaders() });
        setAccess(response.ok ? "open" : "locked");
      } catch {
        setAccess("locked");
      }
    })();
  }, []);

  useEffect(() => {
    if (access !== "open") return;
    api.templates().then(setTemplates).catch((reason: Error) => setError(reason.message));
  }, [access]);

  useEffect(() => {
    if (!session && !restoring) {
      refreshSessions();
    }
  }, [session, restoring, refreshSessions]);

  useEffect(() => {
    if (access !== "open") return;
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
  }, [access]);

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
      setActiveView("result");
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

  const startRevision = async (input: { brief: string; extraTurns: number }) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.revise(session.id, input);
      setSession(updated);
      setRevisionOpen(false);
      setActiveView("timeline");
      const restoredMessages = await api.sessionMessages(session.id);
      setMessages(restoredMessages);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Revision fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  const decideGate = async (decision: "approve" | "reject", answer?: string) => {
    if (!session?.pendingGate) return;
    setBusy(true);
    try {
      setSession(
        await api.decideGate(session.id, session.pendingGate.id, decision, answer)
      );
      if (answer) {
        const restoredMessages = await api.sessionMessages(session.id);
        setMessages(restoredMessages);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Freigabe fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  const newSession = () => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(null);
    setAgents([]);
    setMessages([]);
    setCost(null);
    setError(null);
    setActiveView("result");
  };

  const openSession = async (sessionId: string) => {
    setBusy(true);
    setError(null);
    try {
      const [payload, restoredCost, restoredMessages] = await Promise.all([
        api.session(sessionId),
        api.sessionCost(sessionId),
        api.sessionMessages(sessionId),
      ]);
      setSession(payload.session);
      setAgents(payload.agents);
      setCost(restoredCost);
      setMessages(restoredMessages);
      setActiveView("result");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Session konnte nicht geladen werden");
      refreshSessions();
    } finally {
      setBusy(false);
    }
  };

  const deleteStoredSession = async (sessionId: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.deleteSession(sessionId);
      if (localStorage.getItem(SESSION_STORAGE_KEY) === sessionId) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
      refreshSessions();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Session konnte nicht gelöscht werden");
    } finally {
      setBusy(false);
    }
  };

  if (access === "checking") {
    return null;
  }

  if (access === "locked") {
    return (
      <AccessGate
        onUnlock={() => {
          setAccess("open");
          api.templates().then(setTemplates).catch((reason: Error) => setError(reason.message));
        }}
      />
    );
  }

  if (!session) {
    if (restoring) return null;
    return (
      <StartScreen
        templates={templates}
        sessions={sessions}
        loading={busy}
        error={error}
        onStart={startSession}
        onOpenSession={openSession}
        onDeleteSession={deleteStoredSession}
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
            <h1 className="session-heading" title={session.goal}>
              {session.title}
            </h1>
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
              {activeView === "result" && (
                <ResultView
                  resultMarkdown={session.resultMarkdown}
                  title={session.goal}
                />
              )}
              {activeView === "timeline" && (
                <TimelineView agents={agents} messages={messages} />
              )}
              {activeView === "detail" && (
                <DetailView agents={agents} messages={messages} />
              )}
              {activeView === "graph" && (
                <GraphView agents={agents} messages={messages} />
              )}
            </div>
          </div>
        </main>
        {error && <div className="shell-error" role="alert">{error}</div>}
        <ApprovalDock gate={session.pendingGate} onDecision={decideGate} busy={busy} />
        <RevisionDialog
          open={revisionOpen}
          busy={busy}
          onCancel={() => setRevisionOpen(false)}
          onConfirm={(input) => void startRevision(input)}
        />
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
          onNewSession={newSession}
          onRevise={() => setRevisionOpen(true)}
        />
      </section>
    </div>
  );
}
