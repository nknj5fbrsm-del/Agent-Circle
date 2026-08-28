export type SessionView = "result" | "timeline" | "detail" | "graph";

interface ViewSwitchProps {
  active: SessionView;
  onChange: (view: SessionView) => void;
}

const views: { id: SessionView; label: string }[] = [
  { id: "result", label: "Ergebnis" },
  { id: "timeline", label: "Verlauf" },
  { id: "detail", label: "Detail" },
  { id: "graph", label: "Graph" },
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
