ALTER TABLE auth_sessions ADD COLUMN last_activity_at TEXT NOT NULL DEFAULT '';

UPDATE auth_sessions
SET last_activity_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE last_activity_at = '';
