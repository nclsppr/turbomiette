-- Optional, independent of score migrations and of the release health check.
CREATE TABLE IF NOT EXISTS profile_transfers (
    address TEXT PRIMARY KEY NOT NULL CHECK (length(address) = 64),
    payload TEXT NOT NULL CHECK (length(payload) BETWEEN 40 AND 88000),
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS profile_transfers_expiry ON profile_transfers(expires);
