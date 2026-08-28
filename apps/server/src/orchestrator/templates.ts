import type { Topic } from "@agent-circle/shared";

export interface AgentDefinition {
  name: string;
  role: string;
  focus: string;
  avatarKey: string;
}

export type TeamTemplateId =
  | "songwriting"
  | "roman-drehbuch"
  | "app-software"
  | "decision"
  | "deep-dive"
  | "launch"
  | "brainstorm-4"
  | "project-plan";

export interface TeamTemplate {
  id: TeamTemplateId;
  name: string;
  agents: AgentDefinition[];
}

const templates: TeamTemplate[] = [
  {
    id: "songwriting",
    name: "Songwriting",
    agents: [
      {
        name: "Lyrik",
        role: "Lyriker:in",
        focus: "Gesungene Zeilen, Hook und Bildsprache — nur Text ohne [ ]",
        avatarKey: "L",
      },
      {
        name: "Regie",
        role: "Regie & Struktur",
        focus: "Sektionen, Instrumente, Dynamik und Vocals — alles in [ ]",
        avatarKey: "R",
      },
      {
        name: "Melodie",
        role: "Komposition",
        focus: "Songform, BPM/Feel und musikalische Spannungsbögen",
        avatarKey: "M",
      },
      {
        name: "Produzent:in",
        role: "Qualität & Kritik",
        focus: "Klischees, Sprache DE/EN, Suno-Tauglichkeit — blockiert Bequemes",
        avatarKey: "P",
      },
      {
        name: "Suno Prompt",
        role: "Suno-Monteur",
        focus: "Finales Suno-Paket erst in Montage-Phase (Style EN + Lyrics)",
        avatarKey: "S",
      },
    ],
  },
  {
    id: "roman-drehbuch",
    name: "Roman / Drehbuch",
    agents: [
      {
        name: "Dramaturgie",
        role: "Dramaturg:in",
        focus: "Plot, Akte, Konflikt und Spannungskurve strukturieren",
        avatarKey: "D",
      },
      {
        name: "Figuren",
        role: "Charakterentwicklung",
        focus: "Figurenbögen, Motivation, Beziehungen und Stimmen",
        avatarKey: "F",
      },
      {
        name: "Weltbau",
        role: "Setting & Atmosphäre",
        focus: "Ort, Zeit, Regeln der Welt und visuelle Bilder",
        avatarKey: "W",
      },
      {
        name: "Lektorat",
        role: "Lektor:in",
        focus: "Stil, Konsistenz, Tempo und Lesbarkeit sichern",
        avatarKey: "K",
      },
    ],
  },
  {
    id: "app-software",
    name: "App / Software",
    agents: [
      {
        name: "Produkt",
        role: "Product Owner",
        focus: "Nutzerproblem, Scope und Erfolgskriterium — ohne Feature-Bloat",
        avatarKey: "P",
      },
      {
        name: "Nutzer:in",
        role: "User-Perspektive",
        focus: "Erstnutzung, Frustration, Klarheit — würde ich das verstehen?",
        avatarKey: "N",
      },
      {
        name: "UX",
        role: "UX/UI",
        focus: "Schnell überschaubares UI, eine Primary Action, First Success ≤3 Schritte",
        avatarKey: "U",
      },
      {
        name: "Technik",
        role: "Architekt:in",
        focus: "Machbarkeit und Datenmodell — ohne UX zu opfern",
        avatarKey: "T",
      },
      {
        name: "Spec-Monteur",
        role: "Spezifikation",
        focus: "Finales Spec-Paket erst in Montage (Journey, UX, Spec, Technik)",
        avatarKey: "S",
      },
    ],
  },
  {
    id: "decision",
    name: "Entscheidung",
    agents: [
      {
        name: "Analyse",
        role: "Analytiker:in",
        focus: "Optionen, Kriterien und Fakten strukturiert gegenüberstellen",
        avatarKey: "A",
      },
      {
        name: "Gegenstimme",
        role: "Devil's Advocate",
        focus: "Schwächen, blinde Flecken und Gegenargumente sichtbar machen",
        avatarKey: "G",
      },
      {
        name: "Stakeholder",
        role: "Stakeholder-Sicht",
        focus: "Auswirkungen auf Nutzer, Team und Rahmenbedingungen bewerten",
        avatarKey: "S",
      },
      {
        name: "Synthese",
        role: "Entscheidungsmoderation",
        focus: "Empfehlung formulieren und offene Punkte benennen",
        avatarKey: "E",
      },
    ],
  },
  {
    id: "deep-dive",
    name: "Deep Dive",
    agents: [
      {
        name: "Recherche",
        role: "Recherche",
        focus: "Quellen, Fakten und relevante Perspektiven sammeln",
        avatarKey: "R",
      },
      {
        name: "Quellenkritik",
        role: "Quellenkritik",
        focus: "Zuverlässigkeit, Lücken und Widersprüche prüfen",
        avatarKey: "Q",
      },
      {
        name: "Struktur",
        role: "Strukturierung",
        focus: "Gliederung, Kernargumente und roter Faden",
        avatarKey: "S",
      },
      {
        name: "Didaktik",
        role: "Didaktik",
        focus: "Verständlichkeit, Beispiele und klare Zusammenfassung",
        avatarKey: "D",
      },
    ],
  },
  {
    id: "launch",
    name: "Launch / Go-to-Market",
    agents: [
      {
        name: "Positionierung",
        role: "Positionierung",
        focus: "Zielgruppe, Nutzenversprechen und Differenzierung",
        avatarKey: "P",
      },
      {
        name: "Marketing",
        role: "Marketing",
        focus: "Kanäle, Botschaften und Launch-Aktivitäten planen",
        avatarKey: "M",
      },
      {
        name: "Pricing",
        role: "Pricing",
        focus: "Preismodell, Pakete und wirtschaftliche Annahmen",
        avatarKey: "€",
      },
      {
        name: "Operations",
        role: "Operations",
        focus: "Timeline, Abhängigkeiten und Umsetzungsrisiken",
        avatarKey: "O",
      },
    ],
  },
  {
    id: "brainstorm-4",
    name: "Brainstorming (4 Agenten)",
    agents: [
      {
        name: "Moderation",
        role: "Moderator:in",
        focus: "Ideenprozess leiten und Themen zusammenführen",
        avatarKey: "M",
      },
      {
        name: "Entdecker:in",
        role: "Ideengeber:in",
        focus: "Vielfältige und unkonventionelle Optionen entwickeln",
        avatarKey: "E",
      },
      {
        name: "Kritiker:in",
        role: "Konstruktive Kritik",
        focus: "Schwächen erkennen und Ideen schärfen",
        avatarKey: "K",
      },
      {
        name: "Konzeptbauer:in",
        role: "Konzeptentwicklung",
        focus: "Vielversprechende Ideen konkret ausarbeiten",
        avatarKey: "B",
      },
    ],
  },
  {
    id: "project-plan",
    name: "Projektplan",
    agents: [
      {
        name: "Planung",
        role: "Projektplaner:in",
        focus: "Meilensteine, Reihenfolge und Verantwortlichkeiten festlegen",
        avatarKey: "P",
      },
      {
        name: "Recherche",
        role: "Fachrecherche",
        focus: "Annahmen, Rahmenbedingungen und Belege sichtbar machen",
        avatarKey: "R",
      },
      {
        name: "Risikoanalyse",
        role: "Risikoanalyst:in",
        focus: "Abhängigkeiten, Risiken und Gegenmaßnahmen identifizieren",
        avatarKey: "K",
      },
      {
        name: "Qualitätsprüfung",
        role: "Reviewer:in",
        focus: "Vollständigkeit und praktische Umsetzbarkeit prüfen",
        avatarKey: "Q",
      },
    ],
  },
];

export function listTemplates(): TeamTemplate[] {
  return templates.map((template) => ({
    ...template,
    agents: template.agents.map((agent) => ({ ...agent })),
  }));
}

export function getTemplate(id: TeamTemplateId | string): TeamTemplate {
  const template = listTemplates().find((item) => item.id === id);
  if (!template) {
    throw new Error(`Unknown template: ${id}`);
  }
  return template;
}

export function suggestTeam(goal: string, topic: Topic): TeamTemplate {
  const text = goal.trim();

  if (
    /\b(song|songs|lyric|lyrics|text|chorus|refrain|verse|strophe|hook|melod|harmon|ep|album|track|suno|produktion|arrangement|gesang)\b/i.test(
      text
    )
  ) {
    return getTemplate("songwriting");
  }
  if (
    /\b(roman|drehbuch|figur|plot|akt|kapitel|dialog|musikdrama|geschichte|erzähl|screenplay|story)\b/i.test(
      text
    )
  ) {
    return getTemplate("roman-drehbuch");
  }
  if (
    /\b(app|software|plugin|ui|ux|api|feature|mvp|code|architektur|webapp|tool)\b/i.test(
      text
    )
  ) {
    return getTemplate("app-software");
  }
  if (
    /\b(entscheid|option|vergleich|empfehl|pro und contra|abwägen|wahl zwischen)\b/i.test(
      text
    )
  ) {
    return getTemplate("decision");
  }
  if (
    /\b(recherche|deep dive|verstehen|zusammenfass|lernen|thema|quellen|analyse|überblick)\b/i.test(
      text
    )
  ) {
    return getTemplate("deep-dive");
  }
  if (
    /\b(launch|go-to-market|marketing|positionier|release|markteinführ|gtm)\b/i.test(
      text
    )
  ) {
    return getTemplate("launch");
  }
  if (
    topic === "project" ||
    /\b(plan|project|roadmap|milestone|meilenstein|deliver|projekt)\b/i.test(text) ||
    text.length > 240
  ) {
    return getTemplate("project-plan");
  }
  return getTemplate("brainstorm-4");
}
