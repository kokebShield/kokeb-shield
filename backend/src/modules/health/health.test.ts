import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { parseEnv } from '../../env.js';

const testEnv = parseEnv({
  PORT: '3001',
  DATABASE_URL: 'postgresql://safepath_dev:safepath_dev_local_only@127.0.0.1:5432/safepath_dev',
  CORS_ORIGINS: 'http://localhost:5173',
  LOG_LEVEL: 'silent',
  APP_ENCRYPTION_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  AI_ENABLED: 'false',
  AI_MODEL: '',
  ANTHROPIC_API_KEY: '',
});

describe('health module & API foundation', () => {
  const apps: Array<Awaited<ReturnType<typeof buildApp>>> = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) {
        await app.close();
      }
    }
  });

  it('GET /api/v1/health returns { status: "ok" }', async () => {
    const app = await buildApp(testEnv);
    apps.push(app);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('returns safe error envelope without stack traces on 404', async () => {
    const app = await buildApp(testEnv);
    apps.push(app);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  it('fails fast when required env variables are missing', () => {
    expect(() => parseEnv({})).toThrow('Invalid API environment configuration');
  });
});
