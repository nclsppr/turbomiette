CREATE TABLE tickets (
    id TEXT PRIMARY KEY,
    track TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    driver TEXT NOT NULL,
    rules INTEGER NOT NULL,
    started INTEGER NOT NULL,
    receipt TEXT
);
CREATE INDEX tickets_expiry ON tickets(started);
CREATE TABLE records (
    player TEXT NOT NULL,
    alias TEXT NOT NULL,
    track TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    rules INTEGER NOT NULL,
    driver TEXT NOT NULL,
    time_ms INTEGER NOT NULL,
    achieved INTEGER NOT NULL,
    PRIMARY KEY (track, difficulty, rules, player)
);
CREATE INDEX podium ON records(track, difficulty, rules, time_ms, achieved, player);
