-- closed classrooms: a room is 'open' (the existing kind, unchanged) or 'class' (teacher-managed, protective defaults).
-- additive only: one new column w/ a default, so every existing room stays 'open' and nothing is rewritten or dropped.
-- creating a 'class' room is still refused unless the site turns CLASSROOMS_ENABLED on (see docs/CLASSROOMS.md)
ALTER TABLE rooms ADD COLUMN mode TEXT NOT NULL DEFAULT 'open';
