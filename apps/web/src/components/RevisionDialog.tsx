interface RevisionDialogProps {
  open: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (input: { brief: string; extraTurns: number }) => void;
}

export function RevisionDialog({
  open,
  busy = false,
  onCancel,
  onConfirm,
}: RevisionDialogProps) {
  if (!open) return null;

  return (
    <div className="revision-overlay" role="presentation" onClick={onCancel}>
      <form
        className="revision-dialog"
        role="dialog"
        aria-labelledby="revision-title"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const brief = String(data.get("brief") ?? "").trim();
          const extraTurns = Number(data.get("extraTurns"));
          if (!brief || !Number.isInteger(extraTurns)) return;
          onConfirm({ brief, extraTurns });
        }}
      >
        <h2 id="revision-title">Revision starten</h2>
        <p>
          Bestehendes Ergebnis bleibt die Basis. Das Team arbeitet deine
          Änderungswünsche ein.
        </p>
        <label>
          Änderungswünsche
          <textarea
            name="brief"
            rows={5}
            required
            disabled={busy}
            placeholder="z. B. Dark Mode ergänzen, REQ-05 schärfen, Onboarding kürzen…"
            autoFocus
          />
        </label>
        <label>
          Extra-Züge
          <input
            name="extraTurns"
            type="number"
            min={5}
            max={50}
            defaultValue={15}
            required
            disabled={busy}
          />
        </label>
        <div className="revision-actions">
          <button
            className="button-quiet"
            type="button"
            disabled={busy}
            onClick={onCancel}
          >
            Abbrechen
          </button>
          <button className="button-approve" type="submit" disabled={busy}>
            {busy ? "Startet…" : "Revision starten"}
          </button>
        </div>
      </form>
    </div>
  );
}
