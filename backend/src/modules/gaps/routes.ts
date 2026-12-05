import { API_ROUTES } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import { createStaffGuard } from '../../plugins/auth.js';
import { GapsQuerySchema, GapsResponseSchema } from './schema.js';
import { getStaffGaps } from './service.js';

export async function registerGapsRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const guard = createStaffGuard(db, env, {
    permission: 'gaps:read',
  });

  typedApp.get(
    API_ROUTES.STAFF_GAPS,
    {
      preHandler: guard,
      schema: {
        querystring: GapsQuerySchema,
        response: {
          200: GapsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const report = await getStaffGaps(db, request.query.region);
      return reply.status(200).send(report);
    },
  );
}
