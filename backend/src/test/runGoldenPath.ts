// OWNER: Jemmy | TASK: A10 | STATUS: implemented
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { STAFF_CSRF_HEADER } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import { generate as generateTotp, generateSecret } from 'otplib';
import { buildApp } from '../app.js';
import { createDbClient, runMigrations } from '../db/client.js';
import { passports, staffUsers } from '../db/schema.js';
import { seedDatabase } from '../db/seed/index.js';
import { parseEnv } from '../env.js';
import { encryptAes256Gcm, hashSecretArgon2id } from '../lib/crypto.js';

export async function runGoldenPathCli(): Promise<void> {
  const dbUrl =
    process.env['TEST_DATABASE_URL'] ??
    process.env['DATABASE_URL'] ??
    'postgresql://safepath_dev:safepath_dev_local_only@127.0.0.1:5432/safepath_test';

  const appKey =
    process.env['APP_ENCRYPTION_KEY'] ?? 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
  const origin = 'http://localhost:5174';

  const env = parseEnv({
    NODE_ENV: 'test',
    PORT: '3001',
    DATABASE_URL: dbUrl,
    CORS_ORIGINS: `http://localhost:5173,${origin}`,
    LOG_LEVEL: 'silent',
    APP_ENCRYPTION_KEY: appKey,
    AI_ENABLED: 'false',
  });

  const { db, pool } = createDbClient(dbUrl);
  await runMigrations(db);
  await seedDatabase(db, appKey);

  const tempEmail = `golden-${randomBytes(4).toString('hex')}@synthetic.local`;
  const tempPassword = randomBytes(12).toString('base64url');
  const tempTotpSecret = generateSecret();
  const [tempStaff] = await db
    .insert(staffUsers)
    .values({
      email: tempEmail,
      role: 'nurse',
      service_id: 'svc-synth-002',
      password_hash: await hashSecretArgon2id(tempPassword),
      totp_secret_enc: encryptAes256Gcm(tempTotpSecret, appKey),
    })
    .returning();

  const app = await buildApp(env, { db });
  const createdIds: string[] = [];

  try {
    const iv = Buffer.alloc(12, 1).toString('base64');
    const ct = Buffer.from('synthetic-golden-path').toString('base64');

    const c1 = await app.inject({
      method: 'POST',
      url: '/api/v1/passports',
      payload: {
        ciphertext: ct,
        iv,
        scopes: ['triage_summary'],
        routing: 'svc-synth-002',
        codeWord: 'golden-check',
        consent: true,
      },
    });
    assert.equal(c1.statusCode, 201);
    const p1 = c1.json();
    createdIds.push(p1.id);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { origin, [STAFF_CSRF_HEADER]: '1' },
      payload: { email: tempEmail, password: tempPassword },
    });
    assert.equal(loginRes.statusCode, 200);
    const preCookie = String(loginRes.headers['set-cookie']).split(';')[0] ?? '';

    const mfaRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa',
      headers: { origin, [STAFF_CSRF_HEADER]: '1', cookie: preCookie },
      payload: { code: await generateTotp({ secret: tempTotpSecret }) },
    });
    assert.equal(mfaRes.statusCode, 200);
    const staffCookie = String(mfaRes.headers['set-cookie']).split(';')[0] ?? '';

    const redeemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/staff/passports/redeem',
      headers: { origin, [STAFF_CSRF_HEADER]: '1', cookie: staffCookie },
      payload: { code: p1.code },
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.equal(redeemRes.json().ciphertext, ct);

    const statusUpdateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/staff/passports/${p1.id}/status`,
      headers: { origin, [STAFF_CSRF_HEADER]: '1', cookie: staffCookie },
      payload: { status: 'accepted' },
    });
    assert.equal(statusUpdateRes.statusCode, 200);
    assert.equal(statusUpdateRes.json().status, 'accepted');

    const checkRes = await app.inject({
      method: 'POST',
      url: '/api/v1/passports/status',
      payload: { code: p1.code, codeWord: 'golden-check' },
    });
    assert.equal(checkRes.statusCode, 200);
    assert.equal(checkRes.json().status, 'accepted');

    const c2 = await app.inject({
      method: 'POST',
      url: '/api/v1/passports',
      payload: {
        ciphertext: ct,
        iv,
        scopes: ['triage_summary'],
        routing: 'svc-synth-002',
        consent: true,
      },
    });
    assert.equal(c2.statusCode, 201);
    const p2 = c2.json();
    createdIds.push(p2.id);

    const revokeRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/passports/${p2.id}`,
      payload: { revokeToken: p2.revokeToken },
    });
    assert.equal(revokeRes.statusCode, 200);
    assert.equal(revokeRes.json().status, 'revoked');

    console.log(
      'Golden-path API check passed (create -> MFA -> redeem -> update -> status -> revoke).',
    );
  } finally {
    for (const id of createdIds) {
      await db.delete(passports).where(eq(passports.id, id));
    }
    if (tempStaff) {
      await db.delete(staffUsers).where(eq(staffUsers.id, tempStaff.id));
    }
    await app.close();
    await pool.end();
  }
}
