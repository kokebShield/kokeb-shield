import { createDbClient, runMigrations } from './db/client.js';
import { loadEnv } from './env.js';

async function migrateDatabase() {
  const env = loadEnv();
  const { db, pool } = createDbClient(env.DATABASE_URL);
  try {
    await runMigrations(db);
  } finally {
    await pool.end();
  }
}

void migrateDatabase().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Database migration failed');
  process.exitCode = 1;
});
