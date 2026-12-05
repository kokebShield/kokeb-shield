import { buildApp } from './app.js';
import { createDbClient, runMigrations } from './db/client.js';
import { loadEnv } from './env.js';
import { startPassportExpiryWorker } from './modules/passports/expiry.js';

async function start(): Promise<void> {
  const env = loadEnv();
  const { db, pool } = createDbClient(env.DATABASE_URL);
  if (env.NODE_ENV === 'production') {
    await runMigrations(db);
  }
  const app = await buildApp(env, { db });
  const expiryWorker = startPassportExpiryWorker(db);

  const shutdown = async () => {
    expiryWorker.stop();
    await app.close();
    await pool.end();
  };

  process.once('SIGINT', () => {
    void shutdown().finally(() => process.exit(0));
  });
  process.once('SIGTERM', () => {
    void shutdown().finally(() => process.exit(0));
  });

  await app.listen({
    port: env.PORT,
    host: '0.0.0.0',
  });
}

start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Failed to start API server');
  process.exit(1);
});
