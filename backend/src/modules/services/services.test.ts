import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { seedDatabase } from '../../db/seed/index.js';
import {
  TEST_APP_ENCRYPTION_KEY,
  createTestEnv,
  resetAllTables,
  setupTestDb,
} from '../../test/pgTestDb.js';

describe('services module (PostgreSQL integration)', () => {
  let dbCtx: Awaited<ReturnType<typeof setupTestDb>>;

  beforeAll(async () => {
    dbCtx = await setupTestDb();
  });

  beforeEach(async () => {
    await resetAllTables(dbCtx.db);
    await seedDatabase(dbCtx.db, TEST_APP_ENCRYPTION_KEY);
  });

  afterAll(async () => {
    await dbCtx.pool.end();
  });

  it('lists seeded synthetic services with filters, pagination, and unverified status', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const allRes = await app.inject({
        method: 'GET',
        url: '/api/v1/services?page=1&limit=5',
      });

      expect(allRes.statusCode).toBe(200);
      const allBody = allRes.json();
      expect(allBody.total).toBe(12);
      expect(allBody.items).toHaveLength(5);
      expect(allBody.synthetic).toBe(true);
      expect(allBody.items[0].verified_by).toBeNull();
      expect(allBody.items[0].names.am).toBe('TODO_REVIEW');

      const filteredRes = await app.inject({
        method: 'GET',
        url: '/api/v1/services?type=shelter&language=ti&capacity_status=full',
      });
      expect(filteredRes.statusCode).toBe(200);
      const filteredBody = filteredRes.json();
      expect(filteredBody.total).toBe(1);
      expect(filteredBody.items[0].id).toBe('svc-synth-005');
    } finally {
      await app.close();
    }
  });

  it('returns service by id, 404 for unknown id, and supports ETag / 304 Not Modified', async () => {
    const app = await buildApp(createTestEnv(), { db: dbCtx.db });
    try {
      const firstRes = await app.inject({
        method: 'GET',
        url: '/api/v1/services/svc-synth-001',
      });

      expect(firstRes.statusCode).toBe(200);
      expect(firstRes.headers['cache-control']).toContain('max-age=60');
      const etag = firstRes.headers['etag'];
      expect(typeof etag).toBe('string');

      const cachedRes = await app.inject({
        method: 'GET',
        url: '/api/v1/services/svc-synth-001',
        headers: {
          'if-none-match': etag as string,
        },
      });
      expect(cachedRes.statusCode).toBe(304);

      const missingRes = await app.inject({
        method: 'GET',
        url: '/api/v1/services/svc-does-not-exist',
      });
      expect(missingRes.statusCode).toBe(404);
      expect(missingRes.json()).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'Service not found',
        },
      });
    } finally {
      await app.close();
    }
  });

  it('keeps seedDatabase idempotent across repeated runs', async () => {
    const secondRun = await seedDatabase(dbCtx.db, TEST_APP_ENCRYPTION_KEY);
    expect(secondRun.servicesCount).toBe(12);
    expect(secondRun.createdStaff).toHaveLength(0);
  });
});
