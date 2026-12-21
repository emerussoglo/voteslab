CREATE TABLE IF NOT EXISTS kyc_requests (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'en_attente',
  document_type TEXT NOT NULL,
  full_name TEXT NOT NULL,
  country TEXT NOT NULL,
  phone TEXT NOT NULL,
  recto_key TEXT NOT NULL,
  verso_key TEXT NOT NULL,
  selfie_key TEXT NOT NULL,
  proof_key TEXT,
  rejection_reason TEXT,
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_kyc_requests_user_requested
  ON kyc_requests (user_id, requested_at);

CREATE INDEX IF NOT EXISTS idx_kyc_requests_status_requested
  ON kyc_requests (status, requested_at);
