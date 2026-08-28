import { useMemo, useState } from "react";
import type { Session } from "@agent-circle/shared";
import { api, type AgentDraft, type CreateSessionInput, type TeamTemplate } from "../api/client";

interface StartScreenProps {
  templates: TeamTemplate[];
  sessions?: Session[];
  loading?: boolean;
  error?: string | null;
  onStart: (input: CreateSessionInput) => void | Promise<void>;
  onOpenSession?: (sessionId: string) => void | Promise<void>;
  onDeleteSession?: (sessionId: string) => void | Promise<void>;
}

const sessionStatusLabels: Record<Session["status"], string> = {
  running: "Läuft",
  paused: "Pausiert",
  awaiting_approval: "Freigabe ausstehend",
  done: "Abgeschlossen",
  error: "Fehler",
  limit_reached: "Limit erreicht",
};

const blankAgent = (index: number): AgentDraft => ({
  name: `Agent ${index + 1}`,
  role: "Expert:in",
  focus: "Neue Perspektiven",
  avatarKey: String(index + 1),
});

export function StartScreen({
  templates,
  sessions = [],
  loading = false,
  error,
  onStart,
  onOpenSession,
  onDeleteSession,
}: StartScreenProps) {
  const [topic, setTopic] = useState<"project" | "brainstorm">("project");
  const [goal, setGoal] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [agents, setAgents] = useState<AgentDraft[]>([]);
  const [maxTurns, setMaxTurns] = useState("40");
  const [maxAgents, setMaxAgents] = useState("8");
  const [softCostUsd, setSoftCostUsd] = useState("0.5");
  const [hardCostUsd, setHardCostUsd] = useState("2");
  const [suggesting, setSuggesting] = useState(false);

  const parsedMaxTurns = Number(maxTurns);
  const parsedMaxAgents = Number(maxAgents);
  const parsedSoftCostUsd = Number(softCostUsd);
  const parsedHardCostUsd = Number(hardCostUsd);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === templateId),
    [templateId, templates]
  );

  const useTemplate = (template?: TeamTemplate) => {
    if (!template) return;
    setTemplateId(template.id);
    setAgents(template.agents.map((agent) => ({ ...agent })));
    setMaxAgents(String(Math.max(Number(maxAgents) || 0, template.agents.length, 8)));
  };

  const suggest = async () => {
    setSuggesting(true);
    try {
      const template = await api.suggestTemplate(goal.trim(), topic);
      useTemplate(template);
    } catch {
      useTemplate(templates[0]);
    } finally {
      setSuggesting(false);
    }
  };

  const updateAgent = (index: number, field: keyof AgentDraft, value: string) => {
    setAgents((current) =>
      current.map((agent, agentIndex) =>
        agentIndex === index
          ? {
              ...agent,
              [field]: value,
              ...(field === "name" && !agent.avatarKey
                ? { avatarKey: value.charAt(0).toUpperCase() }
                : {}),
            }
          : agent
      )
    );
  };

  const canStart =
    goal.trim().length > 0 &&
    agents.length > 0 &&
    agents.length <= parsedMaxAgents &&
    parsedMaxTurns >= 1 &&
    parsedMaxAgents >= Math.max(1, agents.length) &&
    parsedSoftCostUsd > 0 &&
    parsedHardCostUsd > parsedSoftCostUsd &&
    agents.every((agent) => agent.name.trim() && agent.role.trim() && agent.focus.trim());

  return (
    <main className="start-screen">
      <section className="start-intro">
        <span className="eyebrow">Agent Circle · Multi-Agent-Arbeitsraum</span>
        <h1>Ein Ziel. Ein Team.<br />Mehr Perspektiven.</h1>
        <p>
          Stelle ein spezialisiertes Agententeam zusammen und beobachte, wie es
          gemeinsam von der Idee zur Entscheidung kommt.
        </p>
        <div className="signal-card" aria-hidden="true">
          <span className="signal-orbit signal-orbit-a" />
          <span className="signal-orbit signal-orbit-b" />
          <span className="signal-core">AC</span>
        </div>
      </section>

      <form
        className="start-panel"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canStart) return;
          void onStart({
            title: goal.trim().slice(0, 80),
            goal: goal.trim(),
            topic,
            agents,
            maxTurns: parsedMaxTurns,
            maxAgents: parsedMaxAgents,
            softCostUsd: parsedSoftCostUsd,
            hardCostUsd: parsedHardCostUsd,
          });
        }}
      >
        <div className="panel-heading">
          <span>Neue Session</span>
          <strong>01</strong>
        </div>

        <fieldset className="topic-toggle">
          <legend>Modus</legend>
          <label className={topic === "project" ? "active" : ""}>
            <input
              type="radio"
              name="topic"
              value="project"
              checked={topic === "project"}
              onChange={() => setTopic("project")}
            />
            Projekt
          </label>
          <label className={topic === "brainstorm" ? "active" : ""}>
            <input
              type="radio"
              name="topic"
              value="brainstorm"
              checked={topic === "brainstorm"}
              onChange={() => setTopic("brainstorm")}
            />
            Brainstorm
          </label>
        </fieldset>

        <label className="field">
          <span>Ziel</span>
          <textarea
            aria-label="Ziel"
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            placeholder="Was soll das Team lösen, planen oder entwickeln?"
            rows={4}
          />
        </label>

        <div className="template-row">
          <label className="field">
            <span>Teamvorlage</span>
            <select
              value={templateId}
              disabled={loading || templates.length === 0}
              onChange={(event) =>
                useTemplate(templates.find((template) => template.id === event.target.value))
              }
            >
              <option value="">Vorlage wählen</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="button-secondary"
            type="button"
            onClick={() => void suggest()}
            disabled={!templates.length || !goal.trim() || loading || suggesting}
          >
            {suggesting ? "Team wird vorgeschlagen…" : "Team vorschlagen"}
          </button>
        </div>

        {agents.length > 0 && (
          <section className="agent-editor">
            <div className="section-label">
              <span>Agenten</span>
              <small>{agents.length} / {maxAgents}</small>
            </div>
            {agents.map((agent, index) => (
              <div className="agent-row" key={`${selectedTemplate?.id ?? "custom"}-${index}`}>
                <span className="agent-index">{String(index + 1).padStart(2, "0")}</span>
                <input
                  aria-label={`Name Agent ${index + 1}`}
                  value={agent.name}
                  onChange={(event) => updateAgent(index, "name", event.target.value)}
                  placeholder="Name"
                />
                <input
                  aria-label={`Rolle Agent ${index + 1}`}
                  value={agent.role}
                  onChange={(event) => updateAgent(index, "role", event.target.value)}
                  placeholder="Rolle"
                />
                <input
                  aria-label={`Fokus Agent ${index + 1}`}
                  value={agent.focus}
                  onChange={(event) => updateAgent(index, "focus", event.target.value)}
                  placeholder="Fokus"
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Agent ${index + 1} entfernen`}
                  onClick={() => setAgents((current) => current.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="add-agent"
              disabled={agents.length >= parsedMaxAgents}
              onClick={() => setAgents((current) => [...current, blankAgent(current.length)])}
            >
              + Agent hinzufügen
            </button>
          </section>
        )}

        <div className="limit-row">
          <label className="field">
            <span>Max. Züge</span>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              value={maxTurns}
              onChange={(event) => setMaxTurns(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Max. Agenten</span>
            <input
              type="number"
              min={Math.max(1, agents.length)}
              inputMode="numeric"
              value={maxAgents}
              onChange={(event) => setMaxAgents(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Kostenwarnung ($)</span>
            <input
              type="number"
              min={0.01}
              step={0.01}
              inputMode="decimal"
              value={softCostUsd}
              onChange={(event) => setSoftCostUsd(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Kostenstopp ($)</span>
            <input
              type="number"
              min={0.02}
              step={0.01}
              inputMode="decimal"
              value={hardCostUsd}
              onChange={(event) => setHardCostUsd(event.target.value)}
            />
          </label>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-primary" type="submit" disabled={!canStart || loading}>
          <span>{loading ? "Session wird gestartet …" : "Session starten"}</span>
          <span aria-hidden="true">↗</span>
        </button>
      </form>

      {sessions.length > 0 && (
        <section className="session-list-panel" aria-labelledby="session-list-heading">
          <div className="panel-heading">
            <h2 id="session-list-heading">Gespeicherte Sessions</h2>
            <strong>02</strong>
          </div>
          <ul className="session-list">
            {sessions.map((item) => (
              <li key={item.id} className="session-list-item">
                <div>
                  <strong>{item.goal}</strong>
                  <span className={`session-list-status status-${item.status}`}>
                    {sessionStatusLabels[item.status]}
                  </span>
                  <small>
                    {item.topic === "project" ? "Projekt" : "Brainstorm"} · {item.turnCount} /{" "}
                    {item.maxTurns} Züge ·{" "}
                    {new Date(item.updatedAt).toLocaleString("de-DE", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </small>
                </div>
                <div className="session-list-actions">
                  <button
                    className="button-quiet"
                    type="button"
                    disabled={loading}
                    onClick={() => void onOpenSession?.(item.id)}
                  >
                    Öffnen
                  </button>
                  <button
                    className="button-danger"
                    type="button"
                    disabled={loading}
                    onClick={() => void onDeleteSession?.(item.id)}
                  >
                    Löschen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
