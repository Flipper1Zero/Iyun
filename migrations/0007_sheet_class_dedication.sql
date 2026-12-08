-- A sheet can be shared with one class only (room_id), and can carry a short dedication.
-- No foreign key on purpose: if the class is deleted the sheet must not turn public, it stays with its author.
ALTER TABLE sheets ADD COLUMN room_id TEXT;
ALTER TABLE sheets ADD COLUMN dedication TEXT NOT NULL DEFAULT '';
