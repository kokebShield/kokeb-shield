import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { createTestEnv } from '../../test/pgTestDb.js';

describe('ussd module (simulated)', () => {
  it('returns simulated CON/END USSD menus', async () => {
    const app = await buildApp(createTestEnv());
    try {
      const menuRes = await app.inject({
        method: 'POST',
        url: '/api/v1/ussd',
        payload: { sessionId: 'sim-session-1', serviceCode: '*000#', text: '' },
      });
      expect(menuRes.statusCode).toBe(200);
      expect(menuRes.json().simulated).toBe(true);
      expect(menuRes.json().directive).toBe('CON');

      const stepRes = await app.inject({
        method: 'POST',
        url: '/api/v1/ussd',
        payload: { sessionId: 'sim-session-1', serviceCode: '*000#', text: '1' },
      });
      expect(stepRes.statusCode).toBe(200);
      expect(stepRes.json().simulated).toBe(true);
      expect(stepRes.json().directive).toBe('END');
    } finally {
      await app.close();
    }
  });

  it('navigates the stateless simulator menu and enforces controls', async () => {
    const app = await buildApp(createTestEnv());
    try {
      const root = await app.inject({
        method: 'POST',
        url: '/api/ussd',
        payload: { sessionId: 'new-session', input: '' },
      });
      expect(root.statusCode).toBe(200);
      expect(root.json().screen).toContain('*000#');
      expect(root.json().screen.length).toBeLessThanOrEqual(160);

      const legal = await app.inject({
        method: 'POST',
        url: '/api/ussd',
        payload: { sessionId: 'new-session', input: '1*2*3' },
      });
      expect(legal.statusCode).toBe(200);
      expect(legal.json().screen).toContain('+251 11 550 8394');
      expect(legal.json().screen.length).toBeLessThanOrEqual(160);

      const invalid = await app.inject({
        method: 'POST',
        url: '/api/ussd',
        payload: { sessionId: 'new-session', input: '1*2*8' },
      });
      expect(invalid.json().screen).toContain('Invalid choice');
      expect(invalid.json().end).toBe(false);

      const back = await app.inject({
        method: 'POST',
        url: '/api/ussd',
        payload: { sessionId: 'new-session', input: '1*2*3*9' },
      });
      expect(back.json().screen).toContain('Safe Path demo');

      const exit = await app.inject({
        method: 'POST',
        url: '/api/ussd',
        payload: { sessionId: 'new-session', input: '00' },
      });
      expect(exit.json()).toMatchObject({ end: true });
    } finally {
      await app.close();
    }
  });
});
