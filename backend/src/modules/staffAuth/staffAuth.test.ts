import { STAFF_CSRF_HEADER, STAFF_SESSION_COOKIE_NAME } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import { generate as generateTotp } from 'otplib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { auditLog, sessions, staffUsers } from '../../db/schema.js';
import { seedDatabase, type SeededStaffCredential } from '../../db/seed/index.js';
import { decryptAes256Gcm, encryptAes256Gcm, sha256Hex } from '../../lib/crypto.js';
import { createStaffGuard } from '../../plugins/auth.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  createTestEnv,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';
import { hasStaffPermission } from './rbac.js';

const ORIGIN = 'http://localhost:5174';

function extractSessionCookie(setCookieHeader: string | string[] | undefined): string {
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  for (const item of list) {
    if (item.startsWith(`${STAFF_SESSION_COOKIE_NAME}=`)) {
      return item.split(';')[0] ?? '';
    }
  }
  return '';
}

describe('staffAuth, MFA, crypto, and RBAC module', () => {
  let dbCtx: Awaited<ReturnType<typeof setupTestDb>>;
  let seededCreds: SeededStaffCredential[];

  beforeAll(async () => {
    dbCtx = await setupTestDb();
  });

  beforeEach(async () => {
    await resetAllTables(dbCtx.db);
    const result = await seedDatabase(dbCtx.db, TEST_APP_ENCRYPTION_KEY);
    seededCreds = result.createdStaff;
  });

  afterAll(async () => {
    await dbCtx.pool.end();
  });

  it('encrypts TOTP secrets with random 96-bit IVs at rest', () => {
    const enc1 = encryptAes256Gcm('JBSWY3DPEHPK3PXP', TEST_APP_ENCRYPTION_KEY);
    const enc2 = encryptAes256Gcm('JBSWY3DPEHPK3PXP', TEST_APP_ENCRYPTION_KEY);
    expect(enc1).not.toBe(enc2);
    expect(enc1.split(':')).toHaveLength(3);
    expect(decryptAes256Gcm(enc1, TEST_APP_ENCRYPTION_KEY)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('enforces full login -> MFA -> session rotation -> /auth/me -> logout lifecycle', async () => {
    const admin = seededCreds.find((c) => c.role === 'admin')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      // Stored TOTP secret in DB must be encrypted, not plaintext
      const dbUserRows = await dbCtx.db
        .select()
        .from(staffUsers)
        .where(eq(staffUsers.email, admin.email));
      expect(dbUserRows[0]?.totp_secret_enc).not.toBe(admin.totpSecret);

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: admin.email, password: admin.password },
      });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.json().mfaRequired).toBe(true);
      expect(loginRes.json().staff.mfaVerified).toBe(false);

      const setCookieRaw = loginRes.headers['set-cookie'];
      const preMfaCookie = extractSessionCookie(setCookieRaw);
      expect(preMfaCookie).toContain(`${STAFF_SESSION_COOKIE_NAME}=`);
      expect(String(setCookieRaw)).toContain('HttpOnly');
      expect(String(setCookieRaw)).toContain('SameSite=Strict');

      const preMfaToken = preMfaCookie.split('=')[1] ?? '';
      const preMfaHash = sha256Hex(preMfaToken);

      const totpCode = await generateTotp({ secret: admin.totpSecret });
      const mfaRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa',
        headers: {
          origin: ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: preMfaCookie,
        },
        payload: { code: totpCode },
      });
      expect(mfaRes.statusCode).toBe(200);
      expect(mfaRes.json().authenticated).toBe(true);
      expect(mfaRes.json().staff.mfaVerified).toBe(true);

      const postMfaCookie = extractSessionCookie(mfaRes.headers['set-cookie']);
      expect(postMfaCookie).not.toBe(preMfaCookie);

      // Old pre-MFA session must be deleted (rotated)
      const oldSessions = await dbCtx.db
        .select()
        .from(sessions)
        .where(eq(sessions.token_hash, preMfaHash));
      expect(oldSessions).toHaveLength(0);

      const meRes = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: postMfaCookie },
      });
      expect(meRes.statusCode).toBe(200);
      expect(meRes.json().staff.email).toBe(admin.email);
      expect(meRes.json().staff.mfaVerified).toBe(true);

      const logoutRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        headers: {
          origin: ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: postMfaCookie,
        },
      });
      expect(logoutRes.statusCode).toBe(200);

      const meAfterLogout = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie: postMfaCookie },
      });
      expect(meAfterLogout.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('locks account after 5 failed attempts and returns generic errors on unknown email', async () => {
    const nurse = seededCreds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const unknownRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: 'nobody@synthetic.local', password: 'WrongPassword123!' },
      });
      expect(unknownRes.statusCode).toBe(401);

      for (let i = 0; i < 4; i += 1) {
        const badRes = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
          payload: { email: nurse.email, password: 'WrongPassword123!' },
        });
        expect(badRes.statusCode).toBe(401);
        expect(badRes.json()).toEqual(unknownRes.json());
      }

      // 5th failed attempt triggers lockout
      const fifthRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: 'WrongPassword123!' },
      });
      expect(fifthRes.statusCode).toBe(423);
      expect(fifthRes.json().error.code).toBe('ACCOUNT_LOCKED');

      // Even correct password is blocked while locked
      const lockedRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      expect(lockedRes.statusCode).toBe(423);
    } finally {
      await app.close();
    }
  });

  it('rejects missing CSRF header or disallowed Origin and invalid TOTP', async () => {
    const nurse = seededCreds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const noCsrf = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN },
        payload: { email: nurse.email, password: nurse.password },
      });
      expect(noCsrf.statusCode).toBe(403);

      const badOrigin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: 'https://evil.example', [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      expect(badOrigin.statusCode).toBe(403);

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      const preMfaCookie = extractSessionCookie(loginRes.headers['set-cookie']);

      const badMfa = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa',
        headers: {
          origin: ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: preMfaCookie,
        },
        payload: { code: '000000' },
      });
      expect(badMfa.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('expires idle sessions after 30 minutes', async () => {
    const nurse = seededCreds.find((c) => c.role === 'nurse')!;
    let currentTime = new Date('2026-12-04T10:00:00.000Z');
    const app = await buildApp(createTestEnv(), {
      db: dbCtx.db,
      staffAuthRoutes: { now: () => currentTime },
    });

    try {
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      const cookie = extractSessionCookie(loginRes.headers['set-cookie']);

      // Advance clock 31 minutes past idle timeout
      currentTime = new Date(currentTime.getTime() + 31 * 60 * 1000);

      const meRes = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { cookie },
      });
      expect(meRes.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('enforces least-privilege RBAC matrix and logs denials in audit_log', async () => {
    expect(hasStaffPermission('admin', 'audit:read')).toBe(true);
    expect(hasStaffPermission('nurse', 'audit:read')).toBe(false);
    expect(hasStaffPermission('nurse', 'alerts:read')).toBe(false);
    expect(hasStaffPermission('shelter_coordinator', 'gaps:read')).toBe(false);
    expect(hasStaffPermission('legal_officer', 'audit:read')).toBe(false);
    expect(hasStaffPermission('counsellor', 'alerts:read')).toBe(false);
    expect(hasStaffPermission('responder', 'alerts:read')).toBe(true);
    expect(hasStaffPermission('responder', 'gaps:read')).toBe(true);
    expect(hasStaffPermission('responder', 'intake:read')).toBe(false);
    expect(hasStaffPermission('responder', 'passport:redeem')).toBe(false);

    const nurse = seededCreds.find((c) => c.role === 'nurse')!;
    const env = createTestEnv();
    const app = await buildApp(env, { db: dbCtx.db });
    app.get(
      '/api/v1/test-admin-only',
      { preHandler: createStaffGuard(dbCtx.db, env, { permission: 'audit:read' }) },
      async () => ({ ok: true }),
    );

    try {
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      const preMfaCookie = extractSessionCookie(loginRes.headers['set-cookie']);

      // Pre-MFA blocked with 403 MFA_REQUIRED
      const preMfaAttempt = await app.inject({
        method: 'GET',
        url: '/api/v1/test-admin-only',
        headers: { cookie: preMfaCookie },
      });
      expect(preMfaAttempt.statusCode).toBe(403);
      expect(preMfaAttempt.json().error.code).toBe('MFA_REQUIRED');

      const totpCode = await generateTotp({ secret: nurse.totpSecret });
      const mfaRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa',
        headers: {
          origin: ORIGIN,
          [STAFF_CSRF_HEADER]: '1',
          cookie: preMfaCookie,
        },
        payload: { code: totpCode },
      });
      const postMfaCookie = extractSessionCookie(mfaRes.headers['set-cookie']);

      // Nurse denied admin-only permission and logged in audit_log
      const deniedRes = await app.inject({
        method: 'GET',
        url: '/api/v1/test-admin-only',
        headers: { cookie: postMfaCookie },
      });
      expect(deniedRes.statusCode).toBe(403);
      expect(deniedRes.json().error.code).toBe('FORBIDDEN');

      const audits = await dbCtx.db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'auth.rbac.denied'));
      expect(audits.length).toBeGreaterThanOrEqual(1);
      expect(audits[0]?.object_id).toBe('audit:read');
    } finally {
      await app.close();
    }
  });

  it('allows single-step login when STAFF_MFA_REQUIRED=false in dev/test and blocks disabling MFA in production', async () => {
    const nurse = seededCreds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv({ STAFF_MFA_REQUIRED: 'false' }), { db: dbCtx.db });

    try {
      expect(() => createTestEnv({ NODE_ENV: 'production', STAFF_MFA_REQUIRED: 'false' })).toThrow(
        /STAFF_MFA_REQUIRED/,
      );

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.json().mfaRequired).toBe(false);
      expect(loginRes.json().staff.mfaVerified).toBe(true);

      const cookie = extractSessionCookie(loginRes.headers['set-cookie']);
      const intakeRes = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/intake',
        headers: { cookie },
      });
      expect(intakeRes.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it('registers a new organization as unverified with CSRF protection, role restriction, and duplicate checks', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const noCsrf = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register-organization',
        headers: { origin: ORIGIN },
        payload: {
          serviceId: 'selam-shelter-test',
          organizationName: 'Selam Safe House',
          serviceType: 'shelter',
          region: 'Addis Ababa',
          phonePublic: 'SYNTHETIC-9100',
          role: 'shelter_coordinator',
          email: 'selam@org.local',
          password: 'SafePassword123!',
        },
      });
      expect(noCsrf.statusCode).toBe(403);

      // Cannot self-register as admin
      const adminSelfReg = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register-organization',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: {
          serviceId: 'fake-admin-org',
          organizationName: 'Fake Admin Org',
          serviceType: 'one_stop_centre',
          region: 'Addis Ababa',
          phonePublic: 'SYNTHETIC-9101',
          role: 'admin',
          email: 'fakeadmin@org.local',
          password: 'SafePassword123!',
        },
      });
      expect(adminSelfReg.statusCode).toBe(400);

      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register-organization',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: {
          serviceId: 'selam-shelter-test',
          organizationName: 'Selam Safe House',
          serviceType: 'shelter',
          region: 'Addis Ababa',
          phonePublic: 'SYNTHETIC-9100',
          role: 'shelter_coordinator',
          email: 'selam@org.local',
          password: 'SafePassword123!',
        },
      });
      expect(createRes.statusCode).toBe(201);
      expect(createRes.json().service.id).toBe('selam-shelter-test');
      expect(createRes.json().service.verified_by).toBeNull();
      expect(createRes.json().staff.role).toBe('shelter_coordinator');
      expect(createRes.json().totpSecret).toBeTruthy();

      const dupRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register-organization',
        headers: { origin: ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: {
          serviceId: 'selam-shelter-test',
          organizationName: 'Duplicate Org',
          serviceType: 'shelter',
          region: 'Addis Ababa',
          phonePublic: 'SYNTHETIC-9102',
          role: 'shelter_coordinator',
          email: 'other@org.local',
          password: 'SafePassword123!',
        },
      });
      expect(dupRes.statusCode).toBe(409);

      const svcRes = await app.inject({
        method: 'GET',
        url: '/api/v1/services/selam-shelter-test',
      });
      expect(svcRes.statusCode).toBe(200);
      expect(svcRes.json().service.names.en).toBe('Selam Safe House');
    } finally {
      await app.close();
    }
  });
});
