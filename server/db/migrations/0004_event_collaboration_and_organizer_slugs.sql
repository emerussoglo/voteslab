CREATE TABLE IF NOT EXISTS event_collaborators (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('scanner', 'gestionnaire')),
  added_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_collaborators_user_status
  ON event_collaborators (user_id, status);

ALTER TABLE organizations ADD COLUMN slug TEXT NOT NULL DEFAULT '';
ALTER TABLE notifications ADD COLUMN user_id TEXT;
ALTER TABLE notifications ADD COLUMN type TEXT;
ALTER TABLE notifications ADD COLUMN message TEXT;
ALTER TABLE notifications ADD COLUMN link TEXT;
ALTER TABLE notifications ADD COLUMN read_at TEXT;
