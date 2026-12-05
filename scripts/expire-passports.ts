// OWNER: Jemmy | TASK: A3 | STATUS: implemented
import { loadEnv } from '../backend/src/env.js';
import { createDbClient } from '../backend/src/db/client.js';
import { expireStalePassports } from '../backend/src/modules/passports/expiry.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const { db, pool } = createDbClient(env.DATABASE_URL);
  try {
    const expiredCount = await expireStalePassports(db);
    console.log(`Expired and wiped ${expiredCount} stale passport(s).`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'Passport expiry job failed');
  process.exit(1);
});
