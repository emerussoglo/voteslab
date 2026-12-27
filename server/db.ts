import { createClient, type Client } from '@libsql/client';
import { VOTE_COMMISSION_PERCENT } from './config.ts';
import { inspectSchema } from './db/schema-inspection.ts';

const dbUrl = process.env.TURSO_DATABASE_URL || 'file:voteslab.db';
const dbAuthToken = process.env.TURSO_AUTH_TOKEN || undefined;

export const db: Client = createClient({
  url: dbUrl,
  authToken: dbAuthToken,
});

let initialization: Promise<void> | undefined;

export async function initDatabase(): Promise<void> {
  if (initialization) return initialization;
  initialization = initializeDatabase().catch((error: unknown) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

async function initializeDatabase(): Promise<void> {
  if (!process.env.TURSO_DATABASE_URL?.trim() || !dbAuthToken?.trim() || dbUrl.startsWith('file:')) {
    throw new Error(
      'Turso est requis. Configurez TURSO_DATABASE_URL et TURSO_AUTH_TOKEN avant de démarrer le serveur.',
    );
  }

  const schemaGaps = await inspectSchema(db);
  if (schemaGaps.length > 0) {
    const details = schemaGaps
      .map((gap) =>
        gap.missingTable
          ? `${gap.table} (table absente)`
          : `${gap.table} (colonnes absentes : ${gap.missingColumns.join(', ')})`,
      )
      .join('; ');
    console.error(
      `Turso: schéma en retard par rapport au code (${details}). Exécutez « npm run db:migrate » sur cette base avant de déployer.`,
    );
  }

  const schemaResult = await db.execute(
    `SELECT COUNT(*) AS table_count FROM sqlite_master WHERE type = 'table' AND name = 'plans'`,
  );
  if (Number(schemaResult.rows[0]?.table_count ?? 0) === 0) {
    throw new Error('Le schéma Turso est absent. Exécutez « npm run db:migrate » avant de démarrer le serveur.');
  }

  await ensureDefaultPlans();
}

async function ensureDefaultPlans(): Promise<void> {
  const plans = [
    {
      id: 'plan_starter',
      name: 'Starter',
      commissionBp: VOTE_COMMISSION_PERCENT * 100,
      options: {
        earlyPayout: false,
        maxEvents: 3,
        teamMembers: 2,
        multiStage: false,
        support: 'Standard e-mail & WhatsApp',
      },
      isCustom: 0,
    },
    {
      id: 'plan_pro',
      name: 'Pro',
      commissionBp: VOTE_COMMISSION_PERCENT * 100,
      options: {
        earlyPayout: true,
        maxEvents: 25,
        teamMembers: 10,
        multiStage: true,
        support: 'Prioritaire 7j/7 + Anti-fraude avancé',
      },
      isCustom: 0,
    },
    {
      id: 'plan_custom',
      name: 'Sur mesure',
      commissionBp: VOTE_COMMISSION_PERCENT * 100,
      options: {
        earlyPayout: true,
        maxEvents: 999,
        teamMembers: 50,
        multiStage: true,
        support: 'Account manager dédié & API webhook',
      },
      isCustom: 1,
    },
  ];

  for (const plan of plans) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO plans (id, name, commission_bp, fixed_fee, options_json, is_custom, active)
            VALUES (?, ?, ?, 0, ?, ?, 1)`,
      args: [plan.id, plan.name, plan.commissionBp, JSON.stringify(plan.options), plan.isCustom],
    });
  }
}
