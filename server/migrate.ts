import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env.local' });
loadEnv();

const { db, initDatabase } = await import('./db.ts');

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

try {
  await initDatabase();
  await applyPayoutMigration();
  console.log('Schéma Turso, commissions de retrait et plans par défaut appliqués.');
} finally {
  await db.close();
}
