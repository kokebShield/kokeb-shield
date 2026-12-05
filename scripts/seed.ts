// OWNER: Jemmy | TASK: A6 | STATUS: implemented (synthetic + partner demo seed)
import { loadEnv } from '../backend/src/env.js';
import { createDbClient, runMigrations } from '../backend/src/db/client.js';
import {
  assertSafeSeedEnvironment,
  seedDatabase,
  seedPartnerOrganizations,
} from '../backend/src/db/seed/index.js';

async function main(): Promise<void> {
  assertSafeSeedEnvironment();
  const env = loadEnv();
  const { db, pool } = createDbClient(env.DATABASE_URL);

  try {
    await runMigrations(db);
    const baseResult = await seedDatabase(db, env.APP_ENCRYPTION_KEY);
    const partnerResult = await seedPartnerOrganizations(db, env.APP_ENCRYPTION_KEY);

    console.log(
      `Seeded ${baseResult.servicesCount} synthetic base services and ${partnerResult.servicesCount} partner NGO/OSC organizations (idempotent; verified_by = NULL).`,
    );

    const allCreated = [...baseResult.createdStaff, ...partnerResult.createdStaff];
    if (allCreated.length > 0) {
      console.log('Generated dev staff credentials (printed ONCE, never committed):');
      for (const staff of allCreated) {
        console.log(
          `  - ${staff.email} | role=${staff.role} | service=${staff.serviceId} | password=${staff.password} | totpSecret=${staff.totpSecret}`,
        );
      }
    } else {
      console.log('Dev staff accounts already exist; no new credentials generated.');
    }
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'Seed failed');
  process.exit(1);
});
