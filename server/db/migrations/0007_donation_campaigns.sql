CREATE TABLE IF NOT EXISTS donation_campaigns (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  goal_amount INTEGER,
  suggested_amounts_json TEXT NOT NULL DEFAULT '[]',
  allow_custom_amount INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  event_id TEXT NOT NULL,
  donor_name TEXT NOT NULL,
  donor_phone TEXT NOT NULL,
  donor_email TEXT NOT NULL DEFAULT '',
  anonymous INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_donations_event_created
  ON donations (event_id, created_at);

ALTER TABLE payouts ADD COLUMN donation_amount INTEGER NOT NULL DEFAULT 0;
