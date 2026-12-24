CREATE TABLE IF NOT EXISTS password_reset_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  code_hash TEXT,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_password_reset_email_created
  ON password_reset_codes (email_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_password_reset_ip_created
  ON password_reset_codes (ip_hash, created_at);
