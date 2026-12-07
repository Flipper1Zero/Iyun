-- Shiur rooms + teacher tools. New tables only (nothing existing is touched), so it is safe to run twice and safe to roll back by dropping them.
-- room_passages: every passage the owner shared live (late joiners land on the newest, the recap lists them)
CREATE TABLE IF NOT EXISTS room_passages(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,ref TEXT NOT NULL,segment INTEGER NOT NULL,url TEXT NOT NULL,shared_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS room_passages_idx ON room_passages(room_id,shared_at);
-- room_questions: a student's question tied to a passage, the owner marks it answered
CREATE TABLE IF NOT EXISTS room_questions(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,ref TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,answered_at TEXT);
CREATE INDEX IF NOT EXISTS room_questions_idx ON room_questions(room_id,created_at);
-- assignments: the owner (teacher) gives the group a passage to read, optional due date
CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,ref TEXT NOT NULL,ref_end TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',due_at TEXT,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS assignments_idx ON assignments(room_id,created_at);
-- assignment_status: a row exists only for a student who chose to share their progress (opt-in), leaving the group deletes it
CREATE TABLE IF NOT EXISTS assignment_status(assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,opened_at TEXT,done_at TEXT,PRIMARY KEY(assignment_id,user_id));
