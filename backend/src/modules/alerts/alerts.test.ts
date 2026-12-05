import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { alerts } from '../../db/schema.js';
import { seedDatabase, type SeededStaffCredential } from '../../db/seed/index.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';

describe('alerts module (simulated)', () => {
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

  it('stores coarse simulated alert and notifies responder SSE stream only', async () => {
    const responder = creds.find((c) => c.role === 'responder')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      const address = await app.listen({ port: 0, host: '127.0.0.1' });
      const responderCookie = await loginStaffForTest(app, responder);

      const ac = new AbortController();
      const sseRes = await fetch(`${address}/api/v1/staff/stream`, {
        headers: { cookie: responderCookie },
        signal: ac.signal,
      });
      const reader = sseRes.body!.getReader();
      const decoder = new TextDecoder();

      const first = await reader.read();
      expect(decoder.decode(first.value)).toContain('event: heartbeat');

      const alertRes = await app.inject({
        method: 'POST',
        url: '/api/v1/alerts',
        payload: {
          kind: 'checkin',
          regionCoarse: 'Synthetic Region A',
        },
      });
      expect(alertRes.statusCode).toBe(201);
      const body = alertRes.json();
      expect(body.simulated).toBe(true);
      expect(body.notice).toContain('No automatic dispatch');

      const second = await reader.read();
      const sseEventText = decoder.decode(second.value);
      expect(sseEventText).toContain('event: alert.created');
      expect(sseEventText).toContain('Synthetic Region A');

      const dbRows = await dbCtx.db.select().from(alerts);
      expect(dbRows).toHaveLength(1);
      expect(dbRows[0]?.region_coarse).toBe('Synthetic Region A');

      ac.abort();
    } finally {
      await app.close();
    }
  });
});
