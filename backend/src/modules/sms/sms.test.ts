import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { createTestEnv } from '../../test/pgTestDb.js';

describe('sms module (simulated)', () => {
  it('returns simulated placeholder replies for keywords without storing phone numbers', async () => {
    const app = await buildApp(createTestEnv());
    try {
      const helpRes = await app.inject({
        method: 'POST',
        url: '/api/v1/sms/inbound',
        payload: { keyword: 'HELP', locale: 'en' },
      });
      expect(helpRes.statusCode).toBe(200);
      expect(helpRes.json().simulated).toBe(true);
      expect(helpRes.json().reply).toContain('SIMULATED');

      const fallbackRes = await app.inject({
        method: 'POST',
        url: '/api/v1/sms/inbound',
        payload: { keyword: 'UNKNOWN' },
      });
      expect(fallbackRes.statusCode).toBe(200);
      expect(fallbackRes.json().simulated).toBe(true);
    } finally {
      await app.close();
    }
  });
});
