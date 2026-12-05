import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { parseEnv } from '../../env.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: 'postgres://localhost:5432/test',
  CORS_ORIGINS: 'http://localhost:5173',
  APP_ENCRYPTION_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  LOG_LEVEL: 'info',
});

describe('pictureAudio routes', () => {
  it('returns picture options and cards with language fallback', async () => {
    const app = await buildApp(testEnv);

    const optRes = await app.inject({ method: 'GET', url: '/api/v1/picture-options?lang=ti' });
    expect(optRes.statusCode).toBe(200);
    const optJson = optRes.json();
    expect(optJson.items).toHaveLength(6);
    expect(optJson.fallbackLanguage).toBe('en');

    const cardRes = await app.inject({
      method: 'GET',
      url: '/api/v1/cards?lang=om&category=immediate',
    });
    expect(cardRes.statusCode).toBe(200);
    const cardJson = cardRes.json();
    expect(cardJson.items.length).toBeGreaterThan(0);
    expect(cardJson.fallbackLanguage).toBe('en');

    await app.close();
  });

  it('rejects invalid query parameters with 400 error shape', async () => {
    const app = await buildApp(testEnv);
    const res = await app.inject({ method: 'GET', url: '/api/v1/cards?lang=xx' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toHaveProperty('error.code', 'VALIDATION_ERROR');
    await app.close();
  });

  it('streams valid audio with Cache-Control header and returns 404 JSON error for missing files', async () => {
    const app = await buildApp(testEnv);

    const okRes = await app.inject({
      method: 'GET',
      url: '/api/v1/audio/en/card-need-doctor_en.mp3',
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.headers['cache-control']).toBe('public, max-age=604800');
    expect(okRes.headers['content-type']).toContain('audio/mpeg');

    const audioRes = await app.inject({
      method: 'GET',
      url: '/api/v1/audio/am/does-not-exist_am.mp3',
    });
    expect(audioRes.statusCode).toBe(404);
    expect(audioRes.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Audio file not found' },
    });

    const cardRes = await app.inject({ method: 'GET', url: '/api/v1/cards/nonexistent-card' });
    expect(cardRes.statusCode).toBe(404);
    expect(cardRes.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Card not found' },
    });

    await app.close();
  });

  it('does not log request bodies or client IP addresses', async () => {
    const loggedLines: string[] = [];
    const captureStream = new Writable({
      write(chunk, _enc, cb) {
        loggedLines.push(chunk.toString('utf8'));
        cb();
      },
    });

    const app = await buildApp(testEnv, { loggerStream: captureStream });
    await app.inject({
      method: 'GET',
      url: '/api/v1/picture-options?lang=en',
      headers: { 'x-forwarded-for': '203.0.113.99' },
    });
    await app.close();

    const joined = loggedLines.join('\n');
    expect(joined).not.toContain('203.0.113.99');
  });
});
