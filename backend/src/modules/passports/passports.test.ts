import { Writable } from 'node:stream';
import { PASSPORT_CODE_ALPHABET, PASSPORT_MAX_CIPHERTEXT_BYTES } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import pino from 'pino';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import { passportEvents, passports } from '../../db/schema.js';
import { seedDatabase } from '../../db/seed/index.js';
import { generatePassportCode } from '../../lib/codes.js';
import { buildLoggerOptions } from '../../plugins/logger.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  createTestEnv,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';
import { expireStalePassports, startPassportExpiryWorker } from './expiry.js';
import {
  InvalidPassportTransitionError,
  assertValidPassportTransition,
  canTransitionPassportStatus,
} from './stateMachine.js';

const SAMPLE_IV = Buffer.alloc(12, 7).toString('base64');
const SAMPLE_CIPHERTEXT = Buffer.from('opaque-client-encrypted-payload').toString('base64');

describe('passports module', () => {
  let dbCtx: Awaited<ReturnType<typeof setupTestDb>>;

  beforeAll(async () => {
    dbCtx = await setupTestDb();
  });

  beforeEach(async () => {
    await resetAllTables(dbCtx.db);
    await seedDatabase(dbCtx.db, TEST_APP_ENCRYPTION_KEY);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await dbCtx.pool.end();
  });

  it('generates 6-char codes from unambiguous alphabet only', () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generatePassportCode();
      expect(code).toHaveLength(6);
      expect(code).not.toMatch(/[0O1IL]/);
      for (const ch of code) {
        expect(PASSPORT_CODE_ALPHABET).toContain(ch);
      }
    }
  });

  it('enforces the passport status state machine', () => {
    expect(canTransitionPassportStatus('issued', 'redeemed')).toBe(true);
    expect(canTransitionPassportStatus('redeemed', 'accepted')).toBe(true);
    expect(canTransitionPassportStatus('accepted', 'referred')).toBe(true);
    expect(canTransitionPassportStatus('referred', 'closed')).toBe(true);
    expect(canTransitionPassportStatus('issued', 'accepted')).toBe(false);
    expect(canTransitionPassportStatus('revoked', 'redeemed')).toBe(false);
    expect(canTransitionPassportStatus('expired', 'accepted')).toBe(false);
    expect(canTransitionPassportStatus('closed', 'referred')).toBe(false);

    expect(() => assertValidPassportTransition('revoked', 'issued')).toThrow(
      InvalidPassportTransitionError,
    );
  });

  it('creates, checks status via revokeToken and codeWord, and revokes while wiping ciphertext', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          codeWord: 'river-stone',
          consent: true,
        },
      });

      expect(createRes.statusCode).toBe(201);
      const created = createRes.json();
      expect(created.code).toHaveLength(6);
      expect(typeof created.revokeToken).toBe('string');

      const statusByToken = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: {
          code: created.code,
          revokeToken: created.revokeToken,
        },
      });
      expect(statusByToken.statusCode).toBe(200);
      expect(statusByToken.json().status).toBe('issued');

      const statusByCodeWord = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: {
          code: created.code,
          codeWord: 'river-stone',
        },
      });
      expect(statusByCodeWord.statusCode).toBe(200);
      expect(statusByCodeWord.json().status).toBe('issued');

      const revokeRes = await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${created.id}`,
        payload: {
          revokeToken: created.revokeToken,
        },
      });
      expect(revokeRes.statusCode).toBe(200);
      expect(revokeRes.json().status).toBe('revoked');

      const dbRows = await dbCtx.db.select().from(passports).where(eq(passports.id, created.id));
      expect(dbRows[0]?.status).toBe('revoked');
      expect(dbRows[0]?.ciphertext).toBeNull();
      expect(dbRows[0]?.iv).toBeNull();
    } finally {
      await app.close();
    }
  });

  it('returns uniform 401 responses for wrong tokens, wrong codeWords, and unknown codes', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: SAMPLE_CIPHERTEXT,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          codeWord: 'correct-word',
          consent: true,
        },
      });
      const created = createRes.json();

      const wrongTokenRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: {
          code: created.code,
          revokeToken: 'X'.repeat(40),
        },
      });
      const wrongCodeWordRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: {
          code: created.code,
          codeWord: 'wrong-word',
        },
      });
      const unknownCodeRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: {
          code: 'ZZZZZZ',
          revokeToken: 'X'.repeat(40),
        },
      });

      expect(wrongTokenRes.statusCode).toBe(401);
      expect(wrongCodeWordRes.statusCode).toBe(401);
      expect(unknownCodeRes.statusCode).toBe(401);
      expect(wrongTokenRes.json()).toEqual(wrongCodeWordRes.json());
      expect(wrongCodeWordRes.json()).toEqual(unknownCodeRes.json());

      const badRevokeRes = await app.inject({
        method: 'DELETE',
        url: `/api/v1/passports/${created.id}`,
        payload: {
          revokeToken: 'X'.repeat(40),
        },
      });
      expect(badRevokeRes.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('rejects oversize ciphertext payloads', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const oversized = Buffer.alloc(PASSPORT_MAX_CIPHERTEXT_BYTES + 1, 9).toString('base64');
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/passports',
        payload: {
          ciphertext: oversized,
          iv: SAMPLE_IV,
          scopes: ['triage_summary'],
          routing: 'svc-synth-001',
          consent: true,
        },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    } finally {
      await app.close();
    }
  });

  it('retries cleanly on duplicate passport code collision', async () => {
    const codes = ['AAA222', 'AAA222', 'BBB333'];
    let idx = 0;
    const app = await buildApp(createTestEnv(), {
      db: dbCtx.db,
      passportRoutes: {
        codeGenerator: () => {
          const val = codes.at(idx) ?? 'CCC444';
          idx += 1;
          return val;
        },
      },
    });

    try {
      const first = await app.inject({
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
      expect(first.statusCode).toBe(201);
      expect(first.json().code).toBe('AAA222');

      const second = await app.inject({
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
      expect(second.statusCode).toBe(201);
      expect(second.json().code).toBe('BBB333');
    } finally {
      await app.close();
    }
  });

  it('enforces strict rate limiting on passport status checks', async () => {
    const app = await buildApp(createTestEnv(), {
      db: dbCtx.db,
      passportRoutes: { rateLimitMax: 3 },
    });
    try {
      for (let i = 0; i < 3; i += 1) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/passports/status',
          payload: {
            code: 'ZZZZZZ',
            revokeToken: 'X'.repeat(40),
          },
        });
        expect(res.statusCode).toBe(401);
      }

      const limitedRes = await app.inject({
        method: 'POST',
        url: '/api/v1/passports/status',
        payload: {
          code: 'ZZZZZZ',
          revokeToken: 'X'.repeat(40),
        },
      });
      expect(limitedRes.statusCode).toBe(429);
      expect(limitedRes.json().error.code).toBe('RATE_LIMITED');
    } finally {
      await app.close();
    }
  });

  it('expires stale passports and wipes ciphertext using a fake clock', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const createRes = await app.inject({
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
      const created = createRes.json();

      // Advance fake clock 25 hours into the future
      vi.useFakeTimers();
      vi.setSystemTime(new Date(Date.now() + 25 * 60 * 60 * 1000));

      const worker = startPassportExpiryWorker(dbCtx.db, 1000);
      await vi.advanceTimersByTimeAsync(1100);
      worker.stop();

      const rows = await dbCtx.db.select().from(passports).where(eq(passports.id, created.id));
      expect(rows[0]?.status).toBe('expired');
      expect(rows[0]?.ciphertext).toBeNull();
      expect(rows[0]?.iv).toBeNull();

      const events = await dbCtx.db
        .select()
        .from(passportEvents)
        .where(eq(passportEvents.passport_id, created.id));
      expect(events.some((e) => e.event === 'expired')).toBe(true);

      // Direct call on already expired rows returns 0
      expect(await expireStalePassports(dbCtx.db, new Date())).toBe(0);
    } finally {
      await app.close();
    }
  });

  it('redacts ciphertext, codes, secrets, headers, cookies, IPs, and bodies from pino logs', () => {
    let captured = '';
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        captured += chunk.toString();
        callback();
      },
    });

    const logger = pino(buildLoggerOptions('info') as pino.LoggerOptions, stream);
    logger.info(
      {
        req: {
          headers: { cookie: 'secret-cookie', authorization: 'Bearer topsecret' },
          body: { ciphertext: 'SECRET_CIPHERTEXT_VALUE', codeWord: 'SECRET_WORD' },
          remoteAddress: '192.0.2.55',
        },
        ciphertext: 'SECRET_CIPHERTEXT_VALUE',
        iv: 'SECRET_IV_VALUE',
        code: '2A3B4C',
        codeWord: 'SECRET_WORD',
        revokeToken: 'SECRET_REVOKE_TOKEN',
        ip: '192.0.2.55',
        event: 'passport_created',
      },
      'passport_event',
    );

    expect(captured).toContain('passport_created');
    expect(captured).toContain('[REDACTED]');
    expect(captured).not.toContain('SECRET_CIPHERTEXT_VALUE');
    expect(captured).not.toContain('SECRET_IV_VALUE');
    expect(captured).not.toContain('2A3B4C');
    expect(captured).not.toContain('SECRET_WORD');
    expect(captured).not.toContain('SECRET_REVOKE_TOKEN');
    expect(captured).not.toContain('secret-cookie');
    expect(captured).not.toContain('192.0.2.55');
  });
});
