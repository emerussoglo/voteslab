import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env.local' });
loadEnv();

const { db, initDatabase } = await import('./db.ts');
const { generateId } = await import('./crypto.ts');
const {
  DONATION_COMMISSION_PERCENT,
  TICKET_COMMISSION_PERCENT,
  VOTE_COMMISSION_PERCENT,
} = await import('./config.ts');

function organizationSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'organisation';
}

async function ensureColumn(table: string, column: string, definition: string): Promise<void> {
  const result = await db.execute(`PRAGMA table_info("${table}")`);
  const existing = new Set(result.rows.map((row) => String(row.name)));
  if (!existing.has(column)) {
    await db.execute(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
  }
}

async function applyPayoutMigration(): Promise<void> {
  const migration = {
    organizations: [
      ['payout_country', "TEXT NOT NULL DEFAULT ''"],
      ['payout_holder_name', "TEXT NOT NULL DEFAULT ''"],
    ],
    payouts: [
      ['payout_country', "TEXT NOT NULL DEFAULT ''"],
      ['account_holder', "TEXT NOT NULL DEFAULT ''"],
      ['vote_amount', 'INTEGER NOT NULL DEFAULT 0'],
      ['ticket_amount', 'INTEGER NOT NULL DEFAULT 0'],
      ['donation_amount', 'INTEGER NOT NULL DEFAULT 0'],
      ['commission_amount', 'INTEGER NOT NULL DEFAULT 0'],
      ['net_amount', 'INTEGER NOT NULL DEFAULT 0'],
    ],
  } as const;

  for (const [table, columns] of Object.entries(migration)) {
    const result = await db.execute(`PRAGMA table_info("${table}")`);
    const existing = new Set(result.rows.map((row) => String(row.name)));
    for (const [column, definition] of columns) {
      if (!existing.has(column)) {
        await db.execute(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
      }
    }
  }
}

async function applySasPayMigration(): Promise<void> {
  const columns = {
    orders: [
      ['payment_provider', "TEXT NOT NULL DEFAULT 'sandbox'"],
      ['saspay_checkout_session_id', 'TEXT'],
      ['saspay_checkout_slug', 'TEXT'],
      ['saspay_checkout_url', 'TEXT'],
      ['saspay_transaction_id', 'TEXT'],
      ['saspay_reference', 'TEXT'],
      ['saspay_status', 'TEXT'],
      ['saspay_last_checked_at', 'TEXT'],
    ],
    transactions_ledger: [
      ['commission_calculated', 'INTEGER NOT NULL DEFAULT 0'],
      ['payment_provider', "TEXT NOT NULL DEFAULT 'sandbox'"],
      ['saspay_amount', 'TEXT'],
      ['saspay_fee', 'TEXT'],
      ['saspay_charged', 'TEXT'],
      ['saspay_net_amount', 'TEXT'],
      ['saspay_fee_charge_mode', 'TEXT'],
    ],
    payouts: [['commission_calculated', 'INTEGER NOT NULL DEFAULT 0']],
  } as const;

  for (const [table, tableColumns] of Object.entries(columns)) {
    for (const [column, definition] of tableColumns) {
      await ensureColumn(table, column, definition);
    }
  }

  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_saspay_transaction_id
    ON orders (saspay_transaction_id)`);
  await db.execute(`CREATE TABLE IF NOT EXISTS saspay_webhook_events (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL,
    reference TEXT NOT NULL,
    event TEXT NOT NULL,
    amount TEXT,
    fee TEXT,
    charged TEXT,
    net_amount TEXT,
    fee_charge_mode TEXT,
    currency TEXT,
    received_at TEXT NOT NULL,
    processed_at TEXT,
    UNIQUE (transaction_id, event)
  )`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_saspay_webhook_events_pending
    ON saspay_webhook_events (processed_at)`);

  const legacyRows = await db.execute({
    sql: `SELECT l.id, l.gross_amount, l.payment_fee, o.type
          FROM transactions_ledger l
          JOIN orders o ON o.id = l.order_id
          WHERE l.commission_calculated = 0`,
  });
  for (const row of legacyRows.rows) {
    const percent =
      row.type === 'ticket'
        ? TICKET_COMMISSION_PERCENT
        : row.type === 'donation'
          ? DONATION_COMMISSION_PERCENT
          : VOTE_COMMISSION_PERCENT;
    const commission = Math.round((Number(row.gross_amount) * percent) / 100);
    const organizerNet = Math.max(0, Number(row.gross_amount) - Number(row.payment_fee) - commission);
    await db.execute({
      sql: `UPDATE transactions_ledger
            SET platform_commission = ?, organizer_net = ?, commission_calculated = 1
            WHERE id = ? AND commission_calculated = 0`,
      args: [commission, organizerNet, row.id],
    });
  }
}

try {
  await initDatabase();
  await applyPayoutMigration();
  await applySasPayMigration();
  await ensureColumn('events', 'badge_enabled', 'INTEGER NOT NULL DEFAULT 0');
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
  const badgeMigration = await db.execute({
    sql: 'SELECT name FROM schema_migrations WHERE name = ?',
    args: ['0009_enable_existing_ticket_badges'],
  });
  if (badgeMigration.rows.length === 0) {
    const transaction = await db.transaction('write');
    try {
      await transaction.execute(
        `UPDATE events SET badge_enabled = 1 WHERE type IN ('ticket', 'both') AND badge_enabled = 0`,
      );
      await transaction.execute({
        sql: 'INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)',
        args: ['0009_enable_existing_ticket_badges', new Date().toISOString()],
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
  await ensureColumn('organizations', 'slug', "TEXT NOT NULL DEFAULT ''");
  await ensureColumn('notifications', 'user_id', 'TEXT');
  await ensureColumn('notifications', 'type', 'TEXT');
  await ensureColumn('notifications', 'message', 'TEXT');
  await ensureColumn('notifications', 'title', 'TEXT');
  await ensureColumn('notifications', 'link', 'TEXT');
  await ensureColumn('notifications', 'read_at', 'TEXT');
  await ensureColumn('notifications', 'lu', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('notifications', 'group_key', 'TEXT');
  await ensureColumn('notifications', 'item_count', 'INTEGER NOT NULL DEFAULT 1');
  await ensureColumn('notifications', 'window_started_at', 'TEXT');
  await db.execute(`CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  )`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions (user_id)`);
  await ensureColumn('auth_sessions', 'last_activity_at', "TEXT NOT NULL DEFAULT ''");
  await db.execute({
    sql: `UPDATE auth_sessions SET last_activity_at = ? WHERE last_activity_at = ''`,
    args: [new Date().toISOString()],
  });
  await db.execute(`CREATE TABLE IF NOT EXISTS password_reset_codes (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    email_hash TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    code_hash TEXT,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    used_at TEXT
  )`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_password_reset_email_created
    ON password_reset_codes (email_hash, created_at)`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_password_reset_ip_created
    ON password_reset_codes (ip_hash, created_at)`);
  await db.execute(`CREATE TABLE IF NOT EXISTS event_collaborator_invitations (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('scanner', 'gestionnaire')),
    added_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    accepted_by TEXT,
    accepted_at TEXT,
    UNIQUE (event_id, email)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS notification_email_queue (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    event_id TEXT NOT NULL,
    group_key TEXT NOT NULL,
    title TEXT NOT NULL,
    items_json TEXT NOT NULL DEFAULT '[]',
    item_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    sent_at TEXT
  )`);
  await ensureColumn('notification_email_queue', 'send_after', 'TEXT');
  await db.execute(`CREATE TABLE IF NOT EXISTS event_collaborators (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('scanner', 'gestionnaire')),
    added_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    created_at TEXT NOT NULL,
    revoked_at TEXT,
    UNIQUE (event_id, user_id)
  )`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_event_collaborators_user_status
    ON event_collaborators (user_id, status)`);

  const organizations = await db.execute('SELECT id, name, slug FROM organizations ORDER BY created_at, id');
  const takenSlugs = new Set<string>();
  for (const organization of organizations.rows) {
    const orgId = String(organization.id);
    const currentSlug = String(organization.slug || '');
    let slug = currentSlug;
    if (!slug || takenSlugs.has(slug)) {
      const base = organizationSlug(String(organization.name || ''));
      slug = base;
      if (takenSlugs.has(slug)) slug = `${base}-${orgId.replace(/[^a-z0-9]/gi, '').slice(-5).toLowerCase()}`;
      while (takenSlugs.has(slug)) slug = `${base}-${generateId().slice(0, 8).toLowerCase()}`;
      await db.execute({ sql: 'UPDATE organizations SET slug = ? WHERE id = ?', args: [slug, orgId] });
    }
    takenSlugs.add(slug);
  }
  await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_slug ON organizations (slug)`);
  console.log('Schéma Turso, commissions, collaborateurs, notifications et slugs appliqués.');
} finally {
  await db.close();
}
