-- accounts the admin has named as reviewers of the draft argument maps (x08/if-042), only these can load drafts through /api/review/drafts
CREATE TABLE IF NOT EXISTS reviewers(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, added_at TEXT NOT NULL);
