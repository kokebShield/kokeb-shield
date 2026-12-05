import { API_ROUTES } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import { createStaffGuard } from '../../plugins/auth.js';
import { AuditQuerySchema, AuditResponseSchema } from './schema.js';
import { listAuditLogs } from './service.js';

export async function registerAuditRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const guard = createStaffGuard(db, env, {
    permission: 'audit:read',
  });

  typedApp.get(
    API_ROUTES.STAFF_AUDIT,
    {
      preHandler: guard,
      schema: {
        querystring: AuditQuerySchema,
        response: {
          200: AuditResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await listAuditLogs(db, request.query.page, request.query.limit);
      return reply.status(200).send(result);
    },
  );
}
