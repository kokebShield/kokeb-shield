import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { seedDatabase, type SeededStaffCredential } from '../../db/seed/index.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';

describe('audit module', () => {
  let dbCtx: Awaited<ReturnType<typeof setupTestDb>>;
  let creds: SeededStaffCredential[];

  beforeAll(async () => {
    dbCtx = await setupTestDb();
  });

  beforeEach(async () => {
    await resetAllTables(dbCtx.db);
    creds = (await seedDatabase(dbCtx.db, TEST_APP_ENCRYPTION_KEY)).createdStaff;
  });

  afterAll(async () => {
    await dbCtx.pool.end();
  });

  it('allows admin to read paginated audit entries (no payloads) and denies non-admins', async () => {
    const admin = creds.find((c) => c.role === 'admin')!;
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const nurseCookie = await loginStaffForTest(app, nurse);
      const denied = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/audit',
        headers: { cookie: nurseCookie },
      });
      expect(denied.statusCode).toBe(403);

      const adminCookie = await loginStaffForTest(app, admin);
      const auditRes = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/audit?page=1&limit=10',
        headers: { cookie: adminCookie },
      });
      expect(auditRes.statusCode).toBe(200);
      const body = auditRes.json();
      expect(body.total).toBeGreaterThanOrEqual(4);
      expect(body.items[0]).not.toHaveProperty('payload');
      expect(body.items.some((i: { action: string }) => i.action === 'auth.rbac.denied')).toBe(
        true,
      );
    } finally {
      await app.close();
    }
  });
});
