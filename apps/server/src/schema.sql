CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  goal TEXT NOT NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL,
  max_turns INTEGER NOT NULL,
  max_agents INTEGER NOT NULL,
  soft_cost_usd REAL NOT NULL DEFAULT 1,
  hard_cost_usd REAL NOT NULL DEFAULT 5,
  turn_count INTEGER NOT NULL DEFAULT 0,
  pending_gate_json TEXT,
  result_markdown TEXT NOT NULL DEFAULT '',
  revision_brief TEXT,
  revision_anchor_turn INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  focus TEXT NOT NULL,
  avatar_key TEXT NOT NULL,
  status TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  from_agent_id TEXT,
  to_agent_id TEXT,
  type TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cost_entries (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  turn_index INTEGER NOT NULL,
  agent_id TEXT,
  usage_json TEXT NOT NULL,
  cost_usd REAL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pricing_meta (
  model_version TEXT PRIMARY KEY,
  input_per_million REAL NOT NULL,
  output_per_million REAL NOT NULL,
  cached_per_million REAL NOT NULL,
  thinking_per_million REAL NOT NULL,
  updated_at INTEGER NOT NULL
);
