import { useState } from "react";

interface ResultViewProps {
  resultMarkdown: string;
  title?: string;
}

function downloadFilename(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "ergebnis"}.md`;
}

export function ResultView({ resultMarkdown, title = "Ergebnis" }: ResultViewProps) {
  const text = resultMarkdown.trim();
  const [copyState, setCopyState] = useState<"idle" | "done" | "error">("idle");

  if (!text) {
    return (
      <div className="view-empty">
        <strong>Noch kein Ergebnis</strong>
        <p>
          Sobald Agenten das gemeinsame Dokument fortschreiben, erscheint es
          hier — unabhängig davon, ob es ein Manuskript, eine Spec oder etwas
          anderes wird.
        </p>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("done");
      window.setTimeout(() => setCopyState("idle"), 1600);
    } catch {
      setCopyState("error");
      window.setTimeout(() => setCopyState("idle"), 2000);
    }
  };

  const download = () => {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = downloadFilename(title);
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="result-view">
      <header className="result-toolbar">
        <span className="eyebrow">Gemeinsames Ergebnis</span>
        <div className="result-actions">
          <button className="button-quiet" type="button" onClick={() => void copy()}>
            {copyState === "done" ? "Kopiert" : copyState === "error" ? "Fehler" : "Kopieren"}
          </button>
          <button className="button-quiet" type="button" onClick={download}>
            Markdown laden
          </button>
        </div>
      </header>
      <pre className="result-document">{text}</pre>
    </article>
  );
}
