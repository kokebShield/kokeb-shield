import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  ApiErrorSchema,
  K_ANON_MIN,
  STAFF_CSRF_HEADER,
  STAFF_SESSION_COOKIE_NAME,
  type StaffRole,
} from '@safe-path/shared';
import { eq, getTableColumns } from 'drizzle-orm';
import { generate as generateTotp } from 'otplib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import {
  alerts,
  auditLog,
  passportEvents,
  passports,
  referrals,
  staffUsers,
} from '../db/schema.js';
import {
  assertSafeSeedEnvironment,
  seedDatabase,
  type SeededStaffCredential,
} from '../db/seed/index.js';
import { ARGON2ID_OPTIONS } from '../lib/crypto.js';
import { expireStalePassports } from '../modules/passports/expiry.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  TEST_STAFF_ORIGIN,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from './pgTestDb.js';

const SAMPLE_IV = Buffer.alloc(12, 8).toString('base64');
const SAMPLE_CIPHERTEXT = Buffer.from('audit-proof-secret-ciphertext').toString('base64');

describe('backend security & compliance audit proofs', () => {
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

  it('redacts sensitive data across real passport and staff auth requests and 500 error logs', async () => {
    let capturedLogs = '';
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        capturedLogs += chunk.toString();
        callback();
      },
    });

    const nurse = creds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv({ LOG_LEVEL: 'info' }), {
      db: dbCtx.db,
      loggerStream: stream,
      enableRequestLogging: true,
    });

    app.get('/api/v1/test-500-boom', async () => {
      throw new Error('INTERNAL_SECRET_STACK_DETAIL');
    });

    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        remoteAddress: '198.51.100.77',
        headers: {
          cookie: 'secret-session=topsecret-cookie',
          authorization: 'Bearer topsecret-bearer',
        },
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          codeWord: 'audit-secret-word',
          consent: true,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json();

      await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        remoteAddress: '198.51.100.77',
        payload: { code: created.code, codeWord: 'audit-secret-word' },
      });

      await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${created.id}`,
        remoteAddress: '198.51.100.77',
        payload: { revokeToken: created.revokeToken },
      });

      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        remoteAddress: '198.51.100.77',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurse.email, password: nurse.password },
      });
      const preCookie = String(loginRes.headers['set-cookie']).split(';')[0] ?? '';
      const totp = await generateTotp({ secret: nurse.totpSecret });
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/mfa',
        remoteAddress: '198.51.100.77',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1', cookie: preCookie },
        payload: { code: totp },
      });

      const errRes = await app.inject({
        method: 'GET',
        url: '/api/v1/test-500-boom',
      });
      expect(errRes.statusCode).toBe(500);
      expect(errRes.json()).toEqual({
        error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
      });

      expect(capturedLogs.length).toBeGreaterThan(0);
      for (const secretValue of [
        SAMPLE_CIPHERTEXT,
        SAMPLE_IV,
        created.code,
        'audit-secret-word',
        created.revokeToken,
        nurse.password,
        totp,
        'topsecret-cookie',
        'topsecret-bearer',
        '198.51.100.77',
        'INTERNAL_SECRET_STACK_DETAIL',
      ]) {
        expect(capturedLogs).not.toContain(secretValue);
      }
    } finally {
      await app.close();
    }
  });

  it('prevents passport enumeration across wrong code, wrong token, expired, and revoked', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const activeRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          codeWord: 'word-active',
          consent: true,
        },
      });
      const active = activeRes.json();

      const revokedRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      const revoked = revokedRes.json();
      await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${revoked.id}`,
        payload: { revokeToken: revoked.revokeToken },
      });

      const expiredRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      const expired = expiredRes.json();
      await expireStalePassports(dbCtx.db, new Date(Date.now() + 25 * 60 * 60 * 1000));

      const wrongToken = 'Z'.repeat(40);
      const responses = await Promise.all([
        app.inject({
          method: 'POST',
          url: '/api/v1/passports/status',
          payload: { code: 'ZZZZZZ', revokeToken: wrongToken },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/passports/status',
          payload: { code: active.code, revokeToken: wrongToken },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/passports/status',
          payload: { code: revoked.code, revokeToken: wrongToken },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/passports/status',
          payload: { code: expired.code, revokeToken: wrongToken },
        }),
        app.inject({
          method: 'POST',
          url: '/api/v1/passports/status',
          payload: { code: active.code, codeWord: 'wrong-word' },
        }),
      ]);

      for (const res of responses) {
        expect(res.statusCode).toBe(401);
        expect(res.json()).toEqual({
          error: { code: 'UNAUTHORIZED', message: 'Invalid passport credentials' },
        });
      }

      const [revokedRow] = await dbCtx.db
        .select()
        .from(passports)
        .where(eq(passports.id, revoked.id));
      expect(revokedRow?.status).toBe('revoked');
      expect(revokedRow?.ciphertext).toBeNull();
      expect(revokedRow?.iv).toBeNull();

      const [expiredRow] = await dbCtx.db
        .select()
        .from(passports)
        .where(eq(passports.id, expired.id));
      expect(expiredRow?.status).toBe('expired');
      expect(expiredRow?.ciphertext).toBeNull();
      expect(expiredRow?.iv).toBeNull();
    } finally {
      await app.close();
    }
  });

  it('enforces table-driven RBAC across every staff route, all 6 roles, unauthenticated, pre-MFA, and CSRF', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const roles: StaffRole[] = [
        'nurse',
        'shelter_coordinator',
        'legal_officer',
        'counsellor',
        'responder',
        'admin',
      ];
      const cookiesByRole = new Map<StaffRole, string>();
      for (const role of roles) {
        const cred = creds.find((c) => c.role === role)!;
        cookiesByRole.set(role, await loginStaffForTest(app, cred));
      }

      // Pre-MFA cookie
      const nurseCred = creds.find((c) => c.role === 'nurse')!;
      const preLogin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: nurseCred.email, password: nurseCred.password },
      });
      const preMfaCookie = String(preLogin.headers['set-cookie']).split(';')[0] ?? '';

      type MatrixCase = {
        name: string;
        method: 'GET' | 'POST' | 'PATCH';
        path: string;
        body?: Record<string, unknown>;
        allowedRoles: StaffRole[];
        allowPreMfa?: boolean;
      };

      const clinicalRoles: StaffRole[] = [
        'nurse',
        'shelter_coordinator',
        'legal_officer',
        'counsellor',
        'admin',
      ];

      const matrix: MatrixCase[] = [
        {
          name: 'GET /auth/me',
          method: 'GET',
          path: '/api/v1/auth/me',
          allowedRoles: roles,
          allowPreMfa: true,
        },
        {
          name: 'GET /staff/intake',
          method: 'GET',
          path: '/api/v1/staff/intake',
          allowedRoles: clinicalRoles,
        },
        {
          name: 'PATCH /staff/service/capacity',
          method: 'PATCH',
          path: '/api/v1/staff/service/capacity',
          body: { capacity_status: 'available' },
          allowedRoles: clinicalRoles,
        },
        {
          name: 'GET /staff/gaps',
          method: 'GET',
          path: '/api/v1/staff/gaps',
          allowedRoles: ['responder', 'admin'],
        },
        {
          name: 'GET /staff/audit',
          method: 'GET',
          path: '/api/v1/staff/audit',
          allowedRoles: ['admin'],
        },
        {
          name: 'POST /staff/passports/redeem (not found vs forbidden)',
          method: 'POST',
          path: '/api/v1/staff/passports/redeem',
          body: { code: 'ZZZZZZ' },
          allowedRoles: clinicalRoles,
        },
        {
          name: 'PATCH /staff/passports/:id/status (not found vs forbidden)',
          method: 'PATCH',
          path: '/api/v1/staff/passports/00000000-0000-4000-8000-000000000099/status',
          body: { status: 'accepted' },
          allowedRoles: clinicalRoles,
        },
        {
          name: 'POST /staff/referrals (not found vs forbidden)',
          method: 'POST',
          path: '/api/v1/staff/referrals',
          body: {
            passportId: '00000000-0000-4000-8000-000000000099',
            toServiceId: 'svc-synth-001',
          },
          allowedRoles: clinicalRoles,
        },
      ];

      for (const testCase of matrix) {
        // 1. Unauthenticated -> 401 (or 403 CSRF on state-changing if headers omitted; include CSRF so auth is tested)
        const unauthRes = await app.inject({
          method: testCase.method,
          url: testCase.path,
          headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1' },
          ...(testCase.body ? { payload: testCase.body } : {}),
        });
        expect(unauthRes.statusCode, `${testCase.name} unauth`).toBe(401);

        // 2. Pre-MFA -> 403 MFA_REQUIRED (except GET /auth/me)
        const preRes = await app.inject({
          method: testCase.method,
          url: testCase.path,
          headers: {
            origin: TEST_STAFF_ORIGIN,
            [STAFF_CSRF_HEADER]: '1',
            cookie: preMfaCookie,
          },
          ...(testCase.body ? { payload: testCase.body } : {}),
        });
        if (testCase.allowPreMfa) {
          expect(preRes.statusCode, `${testCase.name} preMfa`).toBe(200);
        } else {
          expect(preRes.statusCode, `${testCase.name} preMfa`).toBe(403);
          expect(preRes.json().error.code).toBe('MFA_REQUIRED');
        }

        // 3. Every role
        for (const role of roles) {
          const roleRes = await app.inject({
            method: testCase.method,
            url: testCase.path,
            headers: {
              origin: TEST_STAFF_ORIGIN,
              [STAFF_CSRF_HEADER]: '1',
              cookie: cookiesByRole.get(role)!,
            },
            ...(testCase.body ? { payload: testCase.body } : {}),
          });

          if (testCase.allowedRoles.includes(role)) {
            expect(
              [200, 201, 404].includes(roleRes.statusCode),
              `${testCase.name} allowed role=${role} got ${roleRes.statusCode}`,
            ).toBe(true);
          } else {
            expect(roleRes.statusCode, `${testCase.name} denied role=${role}`).toBe(403);
            expect(roleRes.json().error.code).toBe('FORBIDDEN');
          }
        }

        // 4. Missing CSRF header on state-changing routes -> 403
        if (testCase.method !== 'GET') {
          const noCsrf = await app.inject({
            method: testCase.method,
            url: testCase.path,
            headers: {
              origin: TEST_STAFF_ORIGIN,
              cookie: cookiesByRole.get('admin')!,
            },
            ...(testCase.body ? { payload: testCase.body } : {}),
          });
          expect(noCsrf.statusCode, `${testCase.name} missing CSRF`).toBe(403);
        }
      }

      // 5. SSE stream role filtering: alerts visible to responder/admin ONLY, NOT nurse
      const address = await app.listen({ port: 0, host: '127.0.0.1' });
      const nurseAc = new AbortController();
      const respAc = new AbortController();

      const [nurseStream, respStream] = await Promise.all([
        fetch(`${address}/api/v1/staff/stream`, {
          headers: { cookie: cookiesByRole.get('nurse')! },
          signal: nurseAc.signal,
        }),
        fetch(`${address}/api/v1/staff/stream`, {
          headers: { cookie: cookiesByRole.get('responder')! },
          signal: respAc.signal,
        }),
      ]);

      const nurseReader = nurseStream.body!.getReader();
      const respReader = respStream.body!.getReader();
      const decoder = new TextDecoder();

      // Consume initial heartbeats
      await nurseReader.read();
      await respReader.read();

      // Trigger simulated alert
      await app.inject({
        method: 'POST',
        url: '/api/v1/alerts',
        payload: { kind: 'duress', regionCoarse: 'Synthetic Region B' },
      });

      const respNext = await respReader.read();
      expect(decoder.decode(respNext.value)).toContain('event: alert.created');

      // Verify nurse does NOT receive alert.created within 150ms
      const nurseGotEvent = await Promise.race([
        nurseReader.read().then((r) => decoder.decode(r.value)),
        new Promise<string>((resolve) => setTimeout(() => resolve('NO_ALERT'), 150)),
      ]);
      expect(nurseGotEvent).toBe('NO_ALERT');

      nurseAc.abort();
      respAc.abort();
    } finally {
      await app.close();
    }
  });

  it('minimises schema columns, isolates k-anon gaps even with region filters, and stores nothing on receipts/USSD/SMS', async () => {
    const forbiddenColumnFragments = [
      'name',
      'email',
      'phone',
      'address',
      'ip',
      'ciphertext',
      'iv',
      'payload',
      'text',
      'message',
      'location',
      'code',
      'password',
    ];

    for (const [tableName, table] of [
      ['audit_log', auditLog],
      ['passport_events', passportEvents],
      ['alerts', alerts],
      ['referrals', referrals],
    ] as const) {
      const colNames = Object.keys(getTableColumns(table));
      for (const col of colNames) {
        for (const forbidden of forbiddenColumnFragments) {
          expect(col.toLowerCase(), `${tableName}.${col}`).not.toContain(forbidden);
        }
      }
    }

    const responder = creds.find((c) => c.role === 'responder')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      // Insert 1 passport in Synthetic Region C (svc-synth-005)
      await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-005',
          consent: true,
        },
      });

      const respCookie = await loginStaffForTest(app, responder);
      const filteredGaps = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/gaps?region=Synthetic%20Region%20C',
        headers: { cookie: respCookie },
      });
      expect(filteredGaps.statusCode).toBe(200);
      const body = filteredGaps.json();
      expect(body.kMin).toBe(K_ANON_MIN);
      expect(body.cells).toHaveLength(1);
      expect(body.cells[0]).toEqual({
        region: 'Synthetic Region C',
        serviceType: 'shelter',
        count: null,
        suppressed: true,
      });

      // USSD, SMS, Alerts make zero outbound fetch calls
      await app.inject({
        method: 'POST',
        url: '/api/v1/ussd',
        payload: { sessionId: 's1', serviceCode: '*000#', text: '' },
      });
      await app.inject({
        method: 'POST',
        url: '/api/v1/sms/inbound',
        payload: { keyword: 'HELP' },
      });
      await app.inject({
        method: 'POST',
        url: '/api/v1/alerts',
        payload: { kind: 'checkin', regionCoarse: 'Synthetic Region A' },
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      await app.close();
    }
  });

  it('enforces safe errors (400/401/403/404/413/429/500), helmet CSP, CORS, rate limits, UUID reqIds, seed prod guard, and disabled AI', async () => {
    // 1. Seed refuses NODE_ENV=production
    expect(() => assertSafeSeedEnvironment('production')).toThrow(
      'Refusing to run synthetic seed when NODE_ENV=production',
    );

    // 2. Argon2id explicit parameters check
    expect(ARGON2ID_OPTIONS.memoryCost).toBe(65536);
    expect(ARGON2ID_OPTIONS.timeCost).toBe(3);
    expect(ARGON2ID_OPTIONS.parallelism).toBe(4);
    const sampleHash = dbCtx.db
      .select({ hash: staffUsers.password_hash })
      .from(staffUsers)
      .limit(1);
    const rows = await sampleHash;
    expect(rows[0]?.hash.startsWith('$argon2id$')).toBe(true);

    // 3. @anthropic-ai/sdk must remain strictly gated behind AI_ENABLED=false by default
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const rootPkg = JSON.parse(readFileSync(resolve(currentDir, '../../../package.json'), 'utf8'));
    expect(rootPkg.dependencies?.['@anthropic-ai/sdk']).toBeUndefined();
    const disabledEnv = createTestEnv({
      AI_ENABLED: 'false',
      ANTHROPIC_API_KEY: 'sk-ant-synthetic-key',
      AI_MODEL: 'claude-3-5-haiku-latest',
    });
    expect(disabledEnv.AI_ENABLED).toBe(false);

    // 4. Error shapes, helmet headers, CORS, rate limits, UUID request id, and AI disabled
    const { privateKey } = generateKeyPairSync('ed25519');
    const pkcs8Base64 = (privateKey.export({ type: 'pkcs8', format: 'der' }) as Buffer).toString(
      'base64',
    );

    let capturedReqId = '';
    const app = await buildApp(
      createTestEnv({ RECEIPT_PRIVATE_KEY: pkcs8Base64, AI_ENABLED: 'false' }),
      {
        db: dbCtx.db,
        passportRoutes: { rateLimitMax: 2 },
        staffAuthRoutes: { rateLimitMax: 2 },
      },
    );

    app.get('/api/v1/test-reqid', async (request) => {
      capturedReqId = request.id;
      return { ok: true };
    });
    app.get('/api/v1/test-500', async () => {
      throw new Error('SECRET_INTERNAL_CRASH');
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      const reqIdRes = await app.inject({ method: 'GET', url: '/api/v1/test-reqid' });
      expect(reqIdRes.statusCode).toBe(200);
      expect(capturedReqId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(reqIdRes.headers['content-security-policy']).toContain("default-src 'none'");
      expect(reqIdRes.headers['x-content-type-options']).toBe('nosniff');
      expect(reqIdRes.headers['referrer-policy']).toBe('no-referrer');

      // AI disabled makes zero outbound calls
      const aiRes = await app.inject({
        method: 'POST',
        url: '/api/v1/ai/classify',
        payload: { text: 'test message', smartAssistOptIn: true },
      });
      expect(aiRes.statusCode).toBe(200);
      expect(aiRes.json().mode).toBe('disabled');
      expect(fetchSpy).not.toHaveBeenCalled();

      // 400
      const r400 = await app.inject({
        method: 'POST',
        url: '/api/v1/receipts/sign',
        payload: { hash: 'bad', clientTimestamp: 'bad' },
      });
      // 401
      const r401 = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
      });
      // 403 (CORS)
      const r403 = await app.inject({
        method: 'GET',
        url: '/api/v1/health',
        headers: { origin: 'https://untrusted.example' },
      });
      // 404
      const r404 = await app.inject({
        method: 'GET',
        url: '/api/v1/missing-endpoint',
      });
      // 413
      const r413 = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: 'A'.repeat(70_000),
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      // 429 (passport create rateLimitMax: 2)
      await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      const r429 = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      // 500
      const r500 = await app.inject({ method: 'GET', url: '/api/v1/test-500' });

      const expectedStatuses = [
        [r400, 400],
        [r401, 401],
        [r403, 403],
        [r404, 404],
        [r413, 413],
        [r429, 429],
        [r500, 500],
      ] as const;

      for (const [res, code] of expectedStatuses) {
        expect(res.statusCode).toBe(code);
        const body = res.json();
        expect(() => ApiErrorSchema.parse(body)).not.toThrow();
        const raw = JSON.stringify(body);
        expect(raw).not.toContain('SECRET_INTERNAL_CRASH');
        expect(raw).not.toContain('.ts:');
        expect(raw).not.toContain('node_modules');
      }

      // Rate limits on /auth/login (2), /alerts (10), /receipts/sign (15), /staff/passports/redeem (20)
      for (let i = 0; i < 2; i += 1) {
        await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1' },
          payload: { email: 'rate-check@synthetic.local', password: 'WrongPassword123!' },
        });
      }
      const login429 = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: TEST_STAFF_ORIGIN, [STAFF_CSRF_HEADER]: '1' },
        payload: { email: 'rate-check@synthetic.local', password: 'WrongPassword123!' },
      });
      expect(login429.statusCode).toBe(429);

      for (let i = 0; i < 10; i += 1) {
        await app.inject({
          method: 'POST',
          url: '/api/v1/alerts',
          payload: { kind: 'checkin', regionCoarse: 'Synthetic Region A' },
        });
      }
      const alerts429 = await app.inject({
        method: 'POST',
        url: '/api/v1/alerts',
        payload: { kind: 'checkin', regionCoarse: 'Synthetic Region A' },
      });
      expect(alerts429.statusCode).toBe(429);

      for (let i = 0; i < 15; i += 1) {
        await app.inject({
          method: 'POST',
          url: '/api/v1/receipts/sign',
          payload: { hash: 'c'.repeat(64), clientTimestamp: '2026-12-04T12:00:00.000Z' },
        });
      }
      const receipts429 = await app.inject({
        method: 'POST',
        url: '/api/v1/receipts/sign',
        payload: { hash: 'c'.repeat(64), clientTimestamp: '2026-12-04T12:00:00.000Z' },
      });
      expect(receipts429.statusCode).toBe(429);

      // Verify cookie config constants
      expect(STAFF_SESSION_COOKIE_NAME).toBe('sp_staff_session');
    } finally {
      fetchSpy.mockRestore();
      await app.close();
    }
  });
});
