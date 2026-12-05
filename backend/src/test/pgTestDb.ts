import { STAFF_CSRF_HEADER, STAFF_SESSION_COOKIE_NAME } from '@safe-path/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { generate as generateTotp } from 'otplib';
import { createDbClient, runMigrations, type DbClient } from '../db/client.js';
import type { SeededStaffCredential } from '../db/seed/index.js';
import { parseEnv, type AppEnv } from '../env.js';

export const TEST_APP_ENCRYPTION_KEY = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
export const TEST_STAFF_ORIGIN = 'http://localhost:5174';

export function getTestDatabaseUrl(): string {
  return (
    process.env['TEST_DATABASE_URL'] ??
    'postgresql://safepath_dev:safepath_dev_local_only@127.0.0.1:5432/safepath_test'
  );
}

export function createTestEnv(overrides: Record<string, string | undefined> = {}): AppEnv {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '3001',
    DATABASE_URL: getTestDatabaseUrl(),
    CORS_ORIGINS: 'http://localhost:5173,http://localhost:5174',
    LOG_LEVEL: 'silent',
    APP_ENCRYPTION_KEY: TEST_APP_ENCRYPTION_KEY,
    AI_ENABLED: 'false',
    AI_MODEL: '',
    ANTHROPIC_API_KEY: '',
    ...overrides,
  });
}

export async function setupTestDb() {
  const { db, pool } = createDbClient(getTestDatabaseUrl());
  await runMigrations(db);
  return { db, pool };
}

export async function resetAllTables(db: DbClient): Promise<void> {
  await db.execute(
    sql`TRUNCATE TABLE alerts, audit_log, referrals, passport_messages, passport_events, passports, sessions, staff_users, services CASCADE`,
  );
}

export async function loginStaffForTest(
  app: FastifyInstance,
  cred: SeededStaffCredential,
): Promise<string> {
  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: {
      origin: TEST_STAFF_ORIGIN,
      [STAFF_CSRF_HEADER]: '1',
    },
    payload: {
      email: cred.email,
      password: cred.password,
    },
  });

  if (loginRes.statusCode !== 200) {
    throw new Error(`Test login failed for ${cred.email}: ${loginRes.statusCode}`);
  }

  const preCookie = extractCookie(loginRes.headers['set-cookie']);
  const code = await generateTotp({ secret: cred.totpSecret });

  const mfaRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/mfa',
    headers: {
      origin: TEST_STAFF_ORIGIN,
      [STAFF_CSRF_HEADER]: '1',
      cookie: preCookie,
    },
    payload: { code },
  });

  if (mfaRes.statusCode !== 200) {
    throw new Error(`Test MFA failed for ${cred.email}: ${mfaRes.statusCode}`);
  }

  return extractCookie(mfaRes.headers['set-cookie']);
}

function extractCookie(setCookie: string | string[] | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
  for (const item of list) {
    if (item.startsWith(`${STAFF_SESSION_COOKIE_NAME}=`)) {
      return item.split(';')[0] ?? '';
    }
  }
  return '';
}
