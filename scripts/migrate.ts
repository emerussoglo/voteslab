import { config as loadEnv } from 'dotenv';
import { createClient } from '@libsql/client';
import { expectedSchemaTables, inspectSchema } from '../server/db/schema-inspection.ts';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ quiet: true });

const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

if (!url || !authToken) {
  throw new Error('Configurez TURSO_DATABASE_URL et TURSO_AUTH_TOKEN avant la migration.');
}

const client = createClient({ url, authToken });

function quoteIdentifier(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function quoteDefault(value: unknown): string {
  if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'bigint') return String(value);
  if (typeof value === 'boolean') return value ? '1' : '0';
  throw new Error(`Valeur DEFAULT non prise en charge : ${String(value)}`);
}

function safeDefault(column: {
  dataType: string;
  default: unknown;
  notNull: boolean;
}): string {
  if (column.default !== undefined) return ` DEFAULT ${quoteDefault(column.default)}`;
  if (!column.notNull) return '';
  if (column.dataType === 'string') return " DEFAULT ''";
  if (column.dataType === 'number' || column.dataType === 'boolean' || column.dataType === 'bigint') {
    return ' DEFAULT 0';
  }
  throw new Error(`Aucune valeur par défaut sûre pour la colonne ${column.dataType}.`);
}

function createTableSql(table: ReturnType<typeof expectedSchemaTables>[number]): string {
  const definitions = table.columns.map((column) => {
    const parts = [quoteIdentifier(column.name), column.getSQLType()];
    if (column.primary) parts.push('PRIMARY KEY');
    if (column.notNull) parts.push('NOT NULL');
    if (column.isUnique) parts.push('UNIQUE');
    if (column.default !== undefined) parts.push(`DEFAULT ${quoteDefault(column.default)}`);
    return parts.join(' ');
  });

  for (const primaryKey of table.primaryKeys) {
    definitions.push(
      `PRIMARY KEY (${primaryKey.columns.map((column) => quoteIdentifier(column.name)).join(', ')})`,
    );
  }
  if (table.name === 'event_collaborator_invitations') {
    definitions.push(`CHECK ("role" IN ('scanner', 'gestionnaire'))`);
  }
  if (table.name === 'event_collaborators') {
    definitions.push(`CHECK ("role" IN ('scanner', 'gestionnaire'))`);
    definitions.push(`CHECK ("status" IN ('active', 'revoked'))`);
  }

  return `CREATE TABLE ${quoteIdentifier(table.name)} (${definitions.join(', ')})`;
}

function createIndexSql(
  tableName: string,
  index: ReturnType<typeof expectedSchemaTables>[number]['indexes'][number],
): string {
  const columns = index.config.columns.map((column) => {
    if (!('name' in column) || typeof column.name !== 'string') {
      throw new Error(`Index ${index.config.name} contient une expression non prise en charge.`);
    }
    return quoteIdentifier(column.name);
  });
  const unique = index.config.unique ? 'UNIQUE ' : '';
  return `CREATE ${unique}INDEX IF NOT EXISTS ${quoteIdentifier(index.config.name!)} ON ${quoteIdentifier(tableName)} (${columns.join(', ')})`;
}

async function migrate(): Promise<void> {
  const tables = expectedSchemaTables();
  const gaps = await inspectSchema(client);
  const gapsByTable = new Map(gaps.map((gap) => [gap.table, gap]));

  for (const table of tables) {
    const gap = gapsByTable.get(table.name);
    if (!gap || gap.missingTable) continue;

    for (const columnName of gap.missingColumns) {
      const column = table.columns.find((candidate) => candidate.name === columnName)!;
      const isPrimaryKeyColumn =
        column.primary || table.primaryKeys.some((key) => key.columns.some((item) => item.name === columnName));
      const isUniqueColumn =
        column.isUnique ||
        table.indexes.some(
          (index) =>
            index.config.unique &&
            index.config.columns.some((item) => 'name' in item && item.name === columnName),
        );
      if (isPrimaryKeyColumn || isUniqueColumn) {
        throw new Error(
          `Migration arrêtée sans modification : ${table.name}.${columnName} porte une contrainte primaire/unique et ne peut pas être ajoutée sûrement à une table existante.`,
        );
      }
    }
  }

  console.log('Migration additive du schéma Turso — aucune ligne métier ne sera modifiée ou supprimée.');

  for (const table of tables) {
    const gap = gapsByTable.get(table.name);
    if (gap?.missingTable) {
      const sql = createTableSql(table);
      await client.execute(sql);
      console.log(`APPLIED: ${sql}`);
      continue;
    }

    for (const columnName of gap?.missingColumns ?? []) {
      const column = table.columns.find((candidate) => candidate.name === columnName)!;
      const definition = [
        quoteIdentifier(column.name),
        column.getSQLType(),
        column.notNull ? 'NOT NULL' : '',
        safeDefault(column),
      ]
        .filter(Boolean)
        .join(' ');
      const sql = `ALTER TABLE ${quoteIdentifier(table.name)} ADD COLUMN ${definition}`;
      await client.execute(sql);
      console.log(`APPLIED: ${sql}`);
    }
  }

  for (const table of tables) {
    const indexResult = await client.execute({
      sql: `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ?`,
      args: [table.name],
    });
    const existingIndexes = new Set(indexResult.rows.map((row) => String(row.name)));
    for (const index of table.indexes) {
      if (existingIndexes.has(index.config.name!)) continue;
      const sql = createIndexSql(table.name, index);
      await client.execute(sql);
      existingIndexes.add(index.config.name!);
      console.log(`APPLIED: ${sql}`);
    }
  }

  const remainingGaps = await inspectSchema(client);
  if (remainingGaps.length > 0) {
    throw new Error(
      `Schéma toujours incomplet : ${remainingGaps
        .map((gap) => `${gap.table}${gap.missingTable ? ' (table absente)' : ` (colonnes: ${gap.missingColumns.join(', ')})`}`)
        .join('; ')}`,
    );
  }

  console.log('Schéma vérifié : toutes les tables et colonnes attendues sont présentes.');
}

try {
  await migrate();
} finally {
  client.close();
}
