import { K_ANON_MIN } from '@safe-path/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { seedDatabase, type SeededStaffCredential } from '../../db/seed/index.js';
import { applyKAnonymity } from '../../lib/kAnon.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  createTestEnv,
  loginStaffForTest,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';

const SAMPLE_IV = Buffer.alloc(12, 5).toString('base64');
const SAMPLE_CIPHERTEXT = Buffer.from('gaps-payload').toString('base64');

describe('gaps module & k-anonymity suppression', () => {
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

  it('suppresses counts below K_ANON_MIN in applyKAnonymity', () => {
    const cells = applyKAnonymity([
      { region: 'Synthetic Region A', serviceType: 'shelter', count: K_ANON_MIN - 1 },
      { region: 'Synthetic Region B', serviceType: 'health_facility', count: K_ANON_MIN },
    ]);

    expect(cells[0]).toEqual({
      region: 'Synthetic Region A',
      serviceType: 'shelter',
      count: null,
      suppressed: true,
    });
    expect(cells[1]).toEqual({
      region: 'Synthetic Region B',
      serviceType: 'health_facility',
      count: K_ANON_MIN,
      suppressed: false,
    });
  });

  it('suppresses small cells in GET /api/v1/staff/gaps and denies non-responders', async () => {
    const responder = creds.find((c) => c.role === 'responder')!;
    const nurse = creds.find((c) => c.role === 'nurse')!;
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });

    try {
      // Create 2 passports routed to svc-synth-004 (shelter, Synthetic Region A -> below K_ANON_MIN=5)
      for (let i = 0; i < 2; i += 1) {
        await app.inject({
          method: 'POST',
          url: '/api/v1/passports',
          payload: {
            ciphertext: SAMPLE_CIPHERTEXT,
            iv: SAMPLE_IV,
            scopes: ['triage_summary'],
            routing: 'svc-synth-004',
            consent: true,
          },
        });
      }

      // Create 5 passports routed to svc-synth-002 (health_facility, Synthetic Region A -> >= K_ANON_MIN=5)
      for (let i = 0; i < K_ANON_MIN; i += 1) {
        await app.inject({
          method: 'POST',
          url: '/api/v1/passports',
          payload: {
            ciphertext: SAMPLE_CIPHERTEXT,
            iv: SAMPLE_IV,
            scopes: ['triage_summary'],
            routing: 'svc-synth-002',
            consent: true,
          },
        });
      }

      const nurseCookie = await loginStaffForTest(app, nurse);
      const denied = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/gaps',
        headers: { cookie: nurseCookie },
      });
      expect(denied.statusCode).toBe(403);

      const responderCookie = await loginStaffForTest(app, responder);
      const gapsRes = await app.inject({
        method: 'GET',
        url: '/api/v1/staff/gaps',
        headers: { cookie: responderCookie },
      });
      expect(gapsRes.statusCode).toBe(200);

      const body = gapsRes.json();
      expect(body.kMin).toBe(K_ANON_MIN);

      const shelterCell = body.cells.find(
        (c: { serviceType: string }) => c.serviceType === 'shelter',
      );
      expect(shelterCell.suppressed).toBe(true);
      expect(shelterCell.count).toBeNull();

      const healthCell = body.cells.find(
        (c: { serviceType: string }) => c.serviceType === 'health_facility',
      );
      expect(healthCell.suppressed).toBe(false);
      expect(healthCell.count).toBe(K_ANON_MIN);
    } finally {
      await app.close();
    }
  });
});
