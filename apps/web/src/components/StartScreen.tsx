import { useMemo, useState } from "react";
import type { AgentDraft, CreateSessionInput, TeamTemplate } from "../api/client";

interface StartScreenProps {
  templates: TeamTemplate[];
  loading?: boolean;
  error?: string | null;
  onStart: (input: CreateSessionInput) => void | Promise<void>;
}

const blankAgent = (index: number): AgentDraft => ({
  name: `Agent ${index + 1}`,
  role: "Expert:in",
  focus: "Neue Perspektiven",
  avatarKey: String(index + 1),
});

export function StartScreen({
  templates,
  loading = false,
  error,
  onStart,
}: StartScreenProps) {
  const [topic, setTopic] = useState<"project" | "brainstorm">("project");
  const [goal, setGoal] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [agents, setAgents] = useState<AgentDraft[]>([]);
  const [maxTurns, setMaxTurns] = useState(100);
  const [maxAgents, setMaxAgents] = useState(8);
  const [softCostUsd, setSoftCostUsd] = useState(1);
  const [hardCostUsd, setHardCostUsd] = useState(5);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === templateId),
    [templateId, templates]
  );

  const useTemplate = (template?: TeamTemplate) => {
    if (!template) return;
    setTemplateId(template.id);
    setAgents(template.agents.map((agent) => ({ ...agent })));
    setMaxAgents((current) => Math.max(current, template.agents.length));
  };

  const suggest = () => {
    const preferred =
      templates.find((template) =>
        topic === "project"
          ? /project|plan/i.test(`${template.id} ${template.name}`)
          : /brainstorm|idea/i.test(`${template.id} ${template.name}`)
      ) ?? templates[0];
    useTemplate(preferred);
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
    agents.length <= maxAgents &&
    softCostUsd > 0 &&
    hardCostUsd > softCostUsd &&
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
            maxTurns,
            maxAgents,
            softCostUsd,
            hardCostUsd,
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
                <option key={template.id} value={template.id}>{template.name}</option>
              ))}
            </select>
          </label>
          <button className="button-secondary" type="button" onClick={suggest} disabled={!templates.length}>
            Team vorschlagen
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
              disabled={agents.length >= maxAgents}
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
              value={maxTurns}
              onChange={(event) => setMaxTurns(Number(event.target.value))}
            />
          </label>
          <label className="field">
            <span>Max. Agenten</span>
            <input
              type="number"
              min={Math.max(1, agents.length)}
              value={maxAgents}
              onChange={(event) => setMaxAgents(Number(event.target.value))}
            />
          </label>
          <label className="field">
            <span>Kostenwarnung ($)</span>
            <input
              type="number"
              min={0.01}
              step={0.01}
              value={softCostUsd}
              onChange={(event) => setSoftCostUsd(Number(event.target.value))}
            />
          </label>
          <label className="field">
            <span>Kostenstopp ($)</span>
            <input
              type="number"
              min={0.02}
              step={0.01}
              value={hardCostUsd}
              onChange={(event) => setHardCostUsd(Number(event.target.value))}
            />
          </label>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-primary" type="submit" disabled={!canStart || loading}>
          <span>{loading ? "Session wird gestartet …" : "Session starten"}</span>
          <span aria-hidden="true">↗</span>
        </button>
      </form>
    </main>
  );
}
