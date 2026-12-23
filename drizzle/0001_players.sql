CREATE TABLE players (
  id TEXT PRIMARY KEY,
  guest INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE games (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES players(id),
  src TEXT NOT NULL,
  size INTEGER NOT NULL,
  hard INTEGER NOT NULL,
  mode TEXT NOT NULL,
  daily TEXT,
  seed INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,
  placed INTEGER NOT NULL DEFAULT 0,
  moves INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  score INTEGER,
  peeked INTEGER NOT NULL DEFAULT 0,
  review INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX player_games ON games(player, started_at DESC);
CREATE INDEX player_pictures ON games(player,src);
CREATE TABLE events (
  game TEXT NOT NULL REFERENCES games(id),
  seq INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  action TEXT NOT NULL,
  placed INTEGER NOT NULL,
  PRIMARY KEY(game,seq)
);
