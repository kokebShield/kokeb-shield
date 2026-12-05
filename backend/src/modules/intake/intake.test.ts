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

const SAMPLE_IV = Buffer.alloc(12, 3).toString('base64');
const SAMPLE_CIPHERTEXT = Buffer.from('intake-encrypted-data').toString('base64');

describe('intake & staff passport operations', () => {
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

  it('redeems passport for owning service, lists metadata-only queue, and updates status', async () => {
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
          scopes: ['triage_summary'],
          routing: nurse.serviceId,
          consent: true,
        },
      });
      const created = createRes.json();

      const shelterCookie = await loginStaffForTest(app, shelter);
      const wrongServiceRedeem = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: {
          origin: TEST_STAFF_ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: shelterCookie,
        },
        payload: { code: created.code },
      });
      expect(wrongServiceRedeem.statusCode).toBe(403);

      const nurseCookie = await loginStaffForTest(app, nurse);
      const redeemRes = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: {
          origin: TEST_STAFF_ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: nurseCookie,
        },
        payload: { code: created.code },
      });
      expect(redeemRes.statusCode).toBe(200);
      expect(redeemRes.json().status).toBe('redeemed');
      expect(redeemRes.json().ciphertext).toBe(SAMPLE_CIPHERTEXT);
      expect(redeemRes.json().iv).toBe(SAMPLE_IV);

      // Re-redeeming an already redeemed passport returns 409 INVALID_TRANSITION
      const secondRedeem = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: {
          origin: TEST_STAFF_ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: nurseCookie,
        },
        payload: { code: created.code },
      });
      expect(secondRedeem.statusCode).toBe(409);

      // Intake queue exposes metadata only (no ciphertext/iv/code)
      const intakeRes = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/intake',
        headers: { cookie: nurseCookie },
      });
      expect(intakeRes.statusCode).toBe(200);
      expect(intakeRes.json().total).toBe(1);
      expect(intakeRes.json().items[0]).not.toHaveProperty('ciphertext');
      expect(intakeRes.json().items[0]).not.toHaveProperty('code');

      const acceptRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/staff/passports/${created.id}/status`,
        headers: {
          origin: TEST_STAFF_ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: nurseCookie,
        },
        payload: { status: 'accepted' },
      });
      expect(acceptRes.statusCode).toBe(200);
      expect(acceptRes.json().status).toBe('accepted');
    } finally {
      await app.close();
    }
  });

  it('returns 410 GONE when trying to redeem a revoked passport', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const createRes = await app.inject({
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
      const created = createRes.json();

      await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${created.id}`,
        payload: { revokeToken: created.revokeToken },
      });

      const nurseCookie = await loginStaffForTest(app, nurse);
      const redeemRes = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: {
          origin: TEST_STAFF_ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: nurseCookie,
        },
        payload: { code: created.code },
      });
      expect(redeemRes.statusCode).toBe(410);
      expect(redeemRes.json().error.code).toBe('GONE');
    } finally {
      await app.close();
    }
  });

  it('streams heartbeat and role/service-filtered events over SSE', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const shelter = creds.find((c) => c.role === 'shelter_coordinator')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const address = await app.listen({ port: 0, host: '127.0.0.1' });
      const nurseCookie = await loginStaffForTest(app, nurse);
      const shelterCookie = await loginStaffForTest(app, shelter);

      const createRes = await app.inject({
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
      const created = createRes.json();

      const ac = new AbortController();
      const sseRes = await fetch(`${address}/api/v1/staff/stream`, {
        headers: { cookie: shelterCookie },
        signal: ac.signal,
      });
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

      const reader = sseRes.body!.getReader();
      const decoder = new TextDecoder();

      const firstChunk = await reader.read();
      const initialText = decoder.decode(firstChunk.value);
      expect(initialText).toContain('event: heartbeat');

      // Redeem as nurse and refer to shelter -> shelter SSE stream receives referral.created
      await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { code: created.code },
      });
      await app.inject({
        method: 'POST',
        url: '/api/v1/staff/referrals',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { passportId: created.id, toServiceId: shelter.serviceId },
      });

      const secondChunk = await reader.read();
      const referralText = decoder.decode(secondChunk.value);
      expect(referralText).toContain('event: referral.created');

      ac.abort();
    } finally {
      await app.close();
    }
  });

  it('supports two-way encrypted messages between survivor and receiving organization and wipes on revoke', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const shelter = creds.find((c) => c.role === 'shelter_coordinator')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const nurseCookie = await loginStaffForTest(app, nurse);
      const shelterCookie = await loginStaffForTest(app, shelter);

      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: nurse.serviceId,
          codeWord: 'river-sage',
          consent: true,
        },
      });
      const created = createRes.json();

      // Survivor sends encrypted follow-up message using code + codeWord
      const survSend = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/messages',
        payload: {
          code: created.code,
          codeWord: 'river-sage',
          ciphertext: Buffer.from('survivor-enc-msg').toString('base64'),
          iv: SAMPLE_IV,
        },
      });
      expect(survSend.statusCode).toBe(201);
      expect(survSend.json().sender).toBe('survivor');

      // Wrong facility staff gets 403
      const forbiddenList = await app.inject({
        method: 'GET',
        url: `/api/v1/staff/passports/${created.id}/messages`,
        headers: { cookie: shelterCookie },
      });
      expect(forbiddenList.statusCode).toBe(403);

      // Owning organization lists & replies
      const staffList = await app.inject({
        method: 'GET',
        url: `/api/v1/staff/passports/${created.id}/messages`,
        headers: { cookie: nurseCookie },
      });
      expect(staffList.statusCode).toBe(200);
      expect(staffList.json().items).toHaveLength(1);

      const staffReply = await app.inject({
        method: 'POST',
        url: `/api/v1/staff/passports/${created.id}/messages`,
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: {
          ciphertext: Buffer.from('org-enc-reply').toString('base64'),
          iv: SAMPLE_IV,
        },
      });
      expect(staffReply.statusCode).toBe(201);
      expect(staffReply.json().sender).toBe('organization');

      // Survivor reads both encrypted messages
      const survList = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/messages/list',
        payload: { code: created.code, revokeToken: created.revokeToken },
      });
      expect(survList.statusCode).toBe(200);
      expect(survList.json().items).toHaveLength(2);

      // Revoking passport wipes messages too
      await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${created.id}`,
        payload: { revokeToken: created.revokeToken },
      });

      const afterRevoke = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/messages/list',
        payload: { code: created.code, revokeToken: created.revokeToken },
      });
      expect(afterRevoke.statusCode).toBe(401);

      const staffAfterRevoke = await app.inject({
        method: 'GET',
        url: `/api/v1/staff/passports/${created.id}/messages`,
        headers: { cookie: nurseCookie },
      });
      expect(staffAfterRevoke.statusCode).toBe(200);
      expect(staffAfterRevoke.json().items).toHaveLength(0);
    } finally {
      await app.close();
    }
  });
});
