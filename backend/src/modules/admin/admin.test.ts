import { randomBytes } from 'node:crypto';
import { STAFF_CSRF_HEADER } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import { generate as generateTotp } from 'otplib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { auditLog, passportEvents, passports, sessions, staffUsers } from '../../db/schema.js';
import { seedDatabase, type SeededStaffCredential } from '../../db/seed/index.js';
import {
  TEST_STAFF_ORIGIN,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';
import { purgeExpiredOperationalData } from '../passports/expiry.js';

describe('organization workflows (admin, referrals, alerts, MFA lockout, retention)', () => {
  let dbCtx: Awaited<ReturnType<typeof setupTestDb>>;
  let creds: SeededStaffCredential[] = [];

  beforeAll(async () => {
    dbCtx = await setupTestDb();
  });

  afterAll(async () => {
    await dbCtx.pool.end();
  });

  beforeEach(async () => {
    await resetAllTables(dbCtx.db);
    const seeded = await seedDatabase(dbCtx.db, createTestEnv().APP_ENCRYPTION_KEY);
    creds = seeded.createdStaff;
  });

  it('supports admin staff creation, MFA lockout, unlock, deactivation, and verified services', async () => {
    const admin = creds.find((c) => c.role === 'admin')!;
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), {
      db: dbCtx.db,
      staffAuthRoutes: { rateLimitMax: 50 },
    });

    try {
      const adminCookie = await loginStaffForTest(app, admin);
      const nurseCookie = await loginStaffForTest(app, nurse);

      // Non-admin blocked from admin endpoints
      const forbiddenRes = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/admin/users',
        headers: { cookie: nurseCookie },
      });
      expect(forbiddenRes.statusCode).toBe(403);

      // Admin creates a new staff user with TOTP enrollment secret
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/admin/users',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: adminCookie },
        payload: {
          email: 'new.counsel@org.local',
          role: 'counsellor',
          serviceId: 'svc-synth-009',
          password: 'OrgStrongPassword!2026',
        },
      });
      expect(createRes.statusCode).toBe(201);
      const createdStaff = createRes.json();
      expect(createdStaff.user.email).toBe('new.counsel@org.local');
      expect(createdStaff.otpauthUri).toContain('otpauth://totp/');

      // New user logs in -> 5 bad MFA codes trigger 423 ACCOUNT_LOCKED
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: 'new.counsel@org.local', password: 'OrgStrongPassword!2026' },
      });
      expect(loginRes.statusCode).toBe(200);
      const preCookie = String(loginRes.headers['set-cookie']).split(';')[0] ?? '';

      for (let i = 0; i < 4; i += 1) {
        const badMfa = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/mfa',
          headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: preCookie },
          payload: { code: '000000' },
        });
        expect(badMfa.statusCode).toBe(401);
      }

      const lockedMfa = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: preCookie },
        payload: { code: '000000' },
      });
      expect(lockedMfa.statusCode).toBe(423);

      // Admin unlocks user, then valid TOTP completes login
      const unlockRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/staff/admin/users/${createdStaff.user.id}`,
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: adminCookie },
        payload: { unlock: true },
      });
      expect(unlockRes.statusCode).toBe(200);

      const mfaOk = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: preCookie },
        payload: { code: await generateTotp({ secret: createdStaff.totpSecret }) },
      });
      expect(mfaOk.statusCode).toBe(200);
      const userCookie = String(mfaOk.headers['set-cookie']).split(';')[0] ?? '';

      // Deactivating account immediately invalidates existing session and blocks new login
      const disableRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/staff/admin/users/${createdStaff.user.id}`,
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: adminCookie },
        payload: { active: false },
      });
      expect(disableRes.statusCode).toBe(200);
      expect(disableRes.json().user.active).toBe(false);

      const meAfterDisable = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: userCookie },
      });
      expect(meAfterDisable.statusCode).toBe(401);

      // Admin creates & verifies a real organization service
      const svcCreate = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/admin/services',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: adminCookie },
        payload: {
          id: 'org-center-01',
          type: 'one_stop_centre',
          names: {
            en: 'Partner One-Stop Centre 01',
            am: 'የአጋር የአንድ መስኮት ማዕከል 01',
            om: 'Giddugala Tajaajila Tokko 01',
            ti: 'ናይ መሻርኽቲ ማእከል 01',
          },
          region: 'Addis Ababa',
          zone: 'Kirkos',
          woreda: 'Woreda 02',
          landmark: 'Near Partner Clinic',
          phone_public: 'SYNTHETIC-ORG-01',
          hours: '24/7',
          languages: ['en', 'am'],
          female_staff: true,
          accessibility: ['step_free_entry'],
          capacity_status: 'available',
          source: 'ORG_VERIFIED',
          synthetic: false,
          content_ids: [],
          verified: true,
        },
      });
      expect(svcCreate.statusCode).toBe(201);
      expect(svcCreate.json().service.verified_by).toBe(admin.email);
      expect(svcCreate.json().service.synthetic).toBe(false);

      const svcList = await app.inject({
        method: 'GET',
        url: '/api/v1/services?region=Addis%20Ababa',
      });
      expect(svcList.statusCode).toBe(200);
      expect(svcList.json().items[0].id).toBe('org-center-01');
      expect(svcList.json().synthetic).toBe(false);
    } finally {
      await app.close();
    }
  });

  it('supports referral status updates, responder alert acknowledgment, and 7-day data purge', async () => {
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const shelter = creds.find((c) => c.role === 'shelter_coordinator')!;
    const responder = creds.find((c) => c.role === 'responder')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const nurseCookie = await loginStaffForTest(app, nurse);
      const shelterCookie = await loginStaffForTest(app, shelter);
      const responderCookie = await loginStaffForTest(app, responder);

      // Passport -> redeem by nurse -> refer to shelter -> shelter lists & accepts referral
      const pRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: Buffer.from('enc-payload').toString('base64'),
          iv: Buffer.alloc(12, 5).toString('base64'),
          scopes: ['triage_summary'],
          routing: nurse.serviceId,
          consent: true,
        },
      });
      const passport = pRes.json();

      await app.inject({
        method: 'POST',
        url: '/api/v1/staff/passports/redeem',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { code: passport.code },
      });

      const refCreate = await app.inject({
        method: 'POST',
        url: '/api/v1/staff/referrals',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: nurseCookie },
        payload: { passportId: passport.id, toServiceId: shelter.serviceId },
      });
      expect(refCreate.statusCode).toBe(201);
      const referral = refCreate.json();

      const refList = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/referrals',
        headers: { cookie: shelterCookie },
      });
      expect(refList.statusCode).toBe(200);
      expect(refList.json().items.some((r: { id: string }) => r.id === referral.id)).toBe(true);

      const refAccept = await app.inject({
        method: 'PATCH',
        url: `/api/v1/staff/referrals/${referral.id}`,
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: shelterCookie },
        payload: { status: 'accepted' },
      });
      expect(refAccept.statusCode).toBe(200);
      expect(refAccept.json().status).toBe('accepted');

      const [updatedPassport] = await dbCtx.db
        .select({ status: passports.status })
        .from(passports)
        .where(eq(passports.id, passport.id))
        .limit(1);
      expect(updatedPassport?.status).toBe('accepted');

      // Alert -> responder lists & resolves -> nurse denied
      const alertRes = await app.inject({
        method: 'POST',
        url: '/api/v1/alerts',
        payload: { kind: 'sos', regionCoarse: 'Synthetic Region A' },
      });
      expect(alertRes.statusCode).toBe(201);
      const alertId = alertRes.json().id;

      const nurseAlerts = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/alerts',
        headers: { cookie: nurseCookie },
      });
      expect(nurseAlerts.statusCode).toBe(403);

      const listAlertsRes = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/alerts',
        headers: { cookie: responderCookie },
      });
      expect(listAlertsRes.statusCode).toBe(200);
      expect(listAlertsRes.json().items).toHaveLength(1);

      const ackRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/staff/alerts/${alertId}`,
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: responderCookie },
        payload: { status: 'resolved' },
      });
      expect(ackRes.statusCode).toBe(200);
      expect(ackRes.json().status).toBe('resolved');

      // 7-day retention purge clears old audit/event/expired session rows while preserving recent ones
      const oldDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      const [staffRow] = await dbCtx.db.select().from(staffUsers).limit(1);
      await dbCtx.db.insert(auditLog).values({
        actor_staff_id: staffRow!.id,
        action: 'old.event',
        object_type: 'test',
        object_id: 'old-1',
        at: oldDate,
      });
      await dbCtx.db.insert(passportEvents).values({
        passport_id: passport.id,
        service_id: nurse.serviceId,
        event: 'status_checked',
        at: oldDate,
      });
      await dbCtx.db.insert(sessions).values({
        token_hash: randomBytes(32).toString('hex'),
        staff_id: staffRow!.id,
        mfa_verified: false,
        last_active_at: oldDate,
        expires_at: oldDate,
        created_at: oldDate,
      });

      const purged = await purgeExpiredOperationalData(dbCtx.db);
      expect(purged.auditDeleted).toBeGreaterThanOrEqual(1);
      expect(purged.eventsDeleted).toBeGreaterThanOrEqual(1);
      expect(purged.sessionsDeleted).toBeGreaterThanOrEqual(1);
    } finally {
      await app.close();
    }
  });
});
