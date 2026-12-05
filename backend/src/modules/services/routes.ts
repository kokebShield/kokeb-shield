import type { ApiError } from '@safe-path/shared';
import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import { sha256Hex } from '../../lib/crypto.js';
import {
  ServiceDetailResponseSchema,
  ServiceIdParamsSchema,
  ServiceListQuerySchema,
  ServiceListResponseSchema,
} from './schema.js';
import { getServiceById, listServices } from './service.js';

function sendWithEtag<T>(request: FastifyRequest, reply: FastifyReply, payload: T): T | undefined {
  const etag = `"${sha256Hex(JSON.stringify(payload))}"`;
  void reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  void reply.header('ETag', etag);

  const ifNoneMatch = request.headers['if-none-match'];
  if (ifNoneMatch === etag) {
    void reply.status(304).send();
    return undefined;
  }

  return payload;
}

export async function registerServicesRoutes(app: FastifyInstance, db: DbClient): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    API_ROUTES.SERVICES,
    {
      schema: {
        querystring: ServiceListQuerySchema,
        response: {
          200: ServiceListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await listServices(db, request.query);
      return sendWithEtag(request, reply, result);
    },
  );

  typedApp.get(
    API_ROUTES.SERVICE_BY_ID,
    {
      schema: {
        params: ServiceIdParamsSchema,
        response: {
          200: ServiceDetailResponseSchema,
          404: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const service = await getServiceById(db, request.params.id);
      if (!service) {
        const errorBody: ApiError = {
          error: {
            code: 'NOT_FOUND',
            message: 'Service not found',
          },
        };
        return reply.status(404).send(errorBody);
      }

      return sendWithEtag(request, reply, { service });
    },
  );
}
