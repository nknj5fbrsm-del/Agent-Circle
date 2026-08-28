/** Robust parsing for agent JSON (fenced, large result strings, partial recovery). */

export function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const candidates = collectJsonCandidates(trimmed);

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        continue;
      }
      return parsed as Record<string, unknown>;
    } catch {
      // try next candidate
    }
  }

  return null;
}

function collectJsonCandidates(text: string): string[] {
  const out: string[] = [];
  const greedyFence = text.match(/```(?:json)?\s*([\s\S]*)\s*```/i);
  if (greedyFence?.[1]) {
    out.push(greedyFence[1].trim());
  }
  const nonGreedyFence = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (nonGreedyFence?.[1]) {
    out.push(nonGreedyFence[1].trim());
  }
  out.push(text);

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    out.push(text.slice(start, end + 1));
  }

  return [...new Set(out.filter(Boolean))];
}

/** Recover a markdown result string when full JSON.parse fails. */
export function extractResultMarkdown(text: string): string | null {
  const key = /"result"\s*:\s*"/i.exec(text);
  if (!key || key.index === undefined) {
    return null;
  }
  const start = key.index + key[0].length;
  let out = "";
  let i = start;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\") {
      const next = text[i + 1];
      if (next === "n") {
        out += "\n";
        i += 2;
        continue;
      }
      if (next === "t") {
        out += "\t";
        i += 2;
        continue;
      }
      if (next === '"' || next === "\\") {
        out += next;
        i += 2;
        continue;
      }
      if (next === "u" && /^[0-9a-fA-F]{4}/.test(text.slice(i + 2, i + 6))) {
        out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16));
        i += 6;
        continue;
      }
      out += next ?? "";
      i += 2;
      continue;
    }
    if (ch === '"') {
      return out.trim().length > 0 ? out : null;
    }
    out += ch;
    i += 1;
  }
  return null;
}

export function extractJsonStringField(
  text: string,
  field: string
): string | null {
  const re = new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, "i");
  const match = text.match(re);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return match[1].replace(/\\n/g, "\n").replace(/\\"/g, '"');
  }
}
