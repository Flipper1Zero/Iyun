-- A closed classroom's owner can make other members co-teachers (role 'coteacher'), and a teacher sees when each member joined.
-- Co-teachers are off unless the site turns them on (CO_TEACHERS_ENABLED), the columns are harmless without it.
ALTER TABLE room_members ADD COLUMN role TEXT NOT NULL DEFAULT 'member';
ALTER TABLE room_members ADD COLUMN joined_at TEXT;
