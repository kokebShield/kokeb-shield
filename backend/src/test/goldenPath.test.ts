import { STAFF_CSRF_HEADER } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { passports } from '../db/schema.js';
import { seedDatabase, type SeededStaffCredential } from '../db/seed/index.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  TEST_STAFF_ORIGIN,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from './pgTestDb.js';

const SAMPLE_IV = Buffer.alloc(12, 11).toString('base64');
const SAMPLE_CIPHERTEXT = Buffer.from('golden-path-encrypted-payload').toString('base64');

describe('golden-path API integration (A10)', () => {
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

  it('completes survivor create -> staff MFA login -> redeem -> status update -> survivor status check -> revoke second passport', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      // 1. Survivor creates first passport
      const create1 = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary', 'care_notes'],
          routing: nurse.serviceId,
          codeWord: 'golden-word',
          consent: true,
        },
      });
      expect(create1.statusCode).toBe(201);
      const p1 = create1.json();

      // 2. Staff logs in with MFA
      const staffCookie = await loginStaffForTest(app, nurse);

      // 3. Staff redeems passport
      const redeemRes = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: staffCookie },
        payload: { code: p1.code },
      });
      expect(redeemRes.statusCode).toBe(200);
      expect(redeemRes.json().ciphertext).toBe(SAMPLE_CIPHERTEXT);

      // 4. Staff updates passport status -> accepted
      const updateRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/staff/passports/${p1.id}/status`,
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: staffCookie },
        payload: { status: 'accepted' },
      });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.json().status).toBe('accepted');

      // 5. Survivor checks status with code + codeWord
      const statusRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: { code: p1.code, codeWord: 'golden-word' },
      });
      expect(statusRes.statusCode).toBe(200);
      expect(statusRes.json().status).toBe('accepted');

      // 6. Survivor creates and revokes a second passport
      const create2 = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: nurse.serviceId,
          consent: true,
        },
      });
      expect(create2.statusCode).toBe(201);
      const p2 = create2.json();

      const revokeRes = await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${p2.id}`,
        payload: { revokeToken: p2.revokeToken },
      });
      expect(revokeRes.statusCode).toBe(200);
      expect(revokeRes.json().status).toBe('revoked');

      const dbRows = await dbCtx.db.select().from(passports).where(eq(passports.id, p2.id));
      expect(dbRows[0]?.ciphertext).toBeNull();
      expect(dbRows[0]?.iv).toBeNull();
    } finally {
      await app.close();
    }
  });
});
