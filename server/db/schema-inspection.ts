import type { Client } from '@libsql/client';
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import * as schema from './schema.ts';

export interface SchemaGap {
  table: string;
  missingTable: boolean;
  missingColumns: string[];
}

export function expectedSchemaTables() {
  return Object.values(schema).map((table) => getTableConfig(table as SQLiteTable));
}

export async function inspectSchema(client: Pick<Client, 'execute'>): Promise<SchemaGap[]> {
  const tablesResult = await client.execute(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
  );
  const existingTables = new Set(tablesResult.rows.map((row) => String(row.name)));
  const gaps: SchemaGap[] = [];

  for (const table of expectedSchemaTables()) {
    if (!existingTables.has(table.name)) {
      gaps.push({ table: table.name, missingTable: true, missingColumns: [] });
      continue;
    }

    const columnResult = await client.execute(`PRAGMA table_info("${table.name.replace(/"/g, '""')}")`);
    const existingColumns = new Set(columnResult.rows.map((row) => String(row.name)));
    const missingColumns = table.columns
      .filter((column) => !existingColumns.has(column.name))
      .map((column) => column.name);
    if (missingColumns.length > 0) {
      gaps.push({ table: table.name, missingTable: false, missingColumns });
    }
  }

  return gaps;
}
