import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env.local' });
loadEnv();

const { db, initDatabase } = await import('./db.ts');

try {
  await initDatabase();
  console.log('Schéma Turso et plans par défaut appliqués.');
} finally {
  await db.close();
}
