export type SessionView = "graph" | "timeline" | "kanban" | "detail";

interface ViewSwitchProps {
  active: SessionView;
  onChange: (view: SessionView) => void;
}

const views: { id: SessionView; label: string }[] = [
  { id: "graph", label: "Graph" },
  { id: "timeline", label: "Timeline" },
  { id: "kanban", label: "Kanban" },
  { id: "detail", label: "Detail" },
];

export function ViewSwitch({ active, onChange }: ViewSwitchProps) {
  return (
    <div className="view-switch" role="tablist" aria-label="Sitzungsansicht">
      {views.map((view) => (
        <button
          key={view.id}
          type="button"
          role="tab"
          aria-selected={active === view.id}
          className={active === view.id ? "is-active" : undefined}
          onClick={() => onChange(view.id)}
        >
          {view.label}
        </button>
      ))}
    </div>
  );
}
