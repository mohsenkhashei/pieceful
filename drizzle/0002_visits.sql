CREATE TABLE visits (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES players(id),
  started_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  active_ms INTEGER NOT NULL DEFAULT 0,
  country TEXT,
  device TEXT NOT NULL,
  browser TEXT NOT NULL,
  platform TEXT NOT NULL,
  language TEXT NOT NULL,
  source TEXT NOT NULL,
  starts INTEGER NOT NULL DEFAULT 0,
  moves INTEGER NOT NULL DEFAULT 0,
  finishes INTEGER NOT NULL DEFAULT 0,
  flagged INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX recent_visits ON visits(started_at DESC);
