-- A sheet's author can let signed-in readers send questions about that sheet. Off unless the site turns it on (SHEET_QUESTIONS_ENABLED).
ALTER TABLE sheets ADD COLUMN allow_questions INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS sheet_questions(id TEXT PRIMARY KEY,sheet_id TEXT NOT NULL REFERENCES sheets(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL,reply TEXT,replied_at TEXT);
CREATE INDEX IF NOT EXISTS sheet_questions_sheet_idx ON sheet_questions(sheet_id,created_at);
