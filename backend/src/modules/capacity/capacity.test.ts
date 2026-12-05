import { STAFF_CSRF_HEADER } from '@safe-path/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { seedDatabase, type SeededStaffCredential } from '../../db/seed/index.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  TEST_STAFF_ORIGIN,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';

describe('capacity module', () => {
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

  it('updates capacity only for owning staff service and denies responder role', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const responder = creds.find((c) => c.role === 'responder')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const nurseCookie = await loginStaffForTest(app, nurse);
      const updateRes = await app.inject({
        method: 'PATCH',
        url: '/api/v1/staff/service/capacity',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { capacity_status: 'full' },
      });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().id).toBe(nurse.serviceId);
      expect(updateRes.json().capacity_status).toBe('full');

      const svcRes = await app.inject({
        method: 'GET',
        url: `/api/v1/services/${nurse.serviceId}`,
      });
      expect(svcRes.json().service.capacity_status).toBe('full');

      const responderCookie = await loginStaffForTest(app, responder);
      const deniedRes = await app.inject({
        method: 'PATCH',
        url: '/api/v1/staff/service/capacity',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: responderCookie },
        payload: { capacity_status: 'paused' },
      });
      expect(deniedRes.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });
});
