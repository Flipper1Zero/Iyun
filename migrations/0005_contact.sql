-- private contact messages: safety reports and parent or school requests, readable only with the admin key.
-- additive only: one new table and one index, nothing is rewritten or dropped.
CREATE TABLE IF NOT EXISTS contact_messages(id TEXT PRIMARY KEY,kind TEXT NOT NULL,body TEXT NOT NULL,reply_to TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,handled INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS contact_handled_idx ON contact_messages(handled,created_at);
