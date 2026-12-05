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

const SAMPLE_IV = Buffer.alloc(12, 4).toString('base64');
const SAMPLE_CIPHERTEXT = Buffer.from('referral-payload').toString('base64');

describe('referrals module', () => {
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

  it('creates a warm handoff referral and moves passport to target intake queue', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const shelter = creds.find((c) => c.role === 'shelter_coordinator')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['referral_routing'],
          routing: nurse.serviceId,
          consent: true,
        },
      });
      const created = createRes.json();

      const nurseCookie = await loginStaffForTest(app, nurse);
      await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { code: created.code },
      });

      const refRes = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/referrals',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { passportId: created.id, toServiceId: shelter.serviceId },
      });
      expect(refRes.statusCode).toBe(201);
      expect(refRes.json().fromServiceId).toBe(nurse.serviceId);
      expect(refRes.json().toServiceId).toBe(shelter.serviceId);
      expect(refRes.json().status).toBe('pending');

      const shelterCookie = await loginStaffForTest(app, shelter);
      const shelterIntake = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/intake',
        headers: { cookie: shelterCookie },
      });
      expect(shelterIntake.statusCode).toBe(200);
      expect(shelterIntake.json().items[0].id).toBe(created.id);
      expect(shelterIntake.json().items[0].status).toBe('referred');

      // Same-service referral rejected
      const sameRes = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/referrals',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: shelterCookie },
        payload: { passportId: created.id, toServiceId: shelter.serviceId },
      });
      expect(sameRes.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
