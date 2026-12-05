import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import { createStaffGuard } from '../../plugins/auth.js';
import { createFeatureGuard } from '../../plugins/featureGuard.js';
import { CapacityUpdateRequestSchema, CapacityUpdateResponseSchema } from './schema.js';
import { updateOwnServiceCapacity } from './service.js';

export async function registerCapacityRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const guard = createStaffGuard(db, env, {
    permission: 'capacity:update',
    requireCsrf: true,
  });
  const capacityFeatureGuard = createFeatureGuard(db, 'live_capacity');

  typedApp.patch(
    API_ROUTES.STAFF_SERVICE_CAPACITY,
    {
      preHandler: [guard, capacityFeatureGuard],
      schema: {
        body: CapacityUpdateRequestSchema,
        response: {
          200: CapacityUpdateResponseSchema,
          404: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await updateOwnServiceCapacity(
        db,
        request.staff!,
        request.body.capacity_status,
      );
      if (!updated) {
        return reply.status(404).send({
          error: { code: 'NOT_FOUND', message: 'Service not found' },
        });
      }
      return reply.status(200).send(updated);
    },
  );
}
