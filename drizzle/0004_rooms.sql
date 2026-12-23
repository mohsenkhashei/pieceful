CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  host TEXT NOT NULL REFERENCES players(id),
  partner TEXT REFERENCES players(id),
  config TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX hosted_rooms ON rooms(host, created_at);
CREATE INDEX joined_rooms ON rooms(partner, created_at);
