import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { schema } from './schema.js';

const { Pool } = pg;

export function createDbClient(databaseUrl: string) {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const db = drizzle(pool, { schema });
  return { db, pool };
}

export type DbClient = ReturnType<typeof createDbClient>['db'];

export async function runMigrations(db: DbClient, migrationsFolder?: string): Promise<void> {
  const defaultFolder = resolve(dirname(fileURLToPath(import.meta.url)), 'migrations');
  await migrate(db, { migrationsFolder: migrationsFolder ?? defaultFolder });
}
