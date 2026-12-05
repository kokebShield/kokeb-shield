import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AppEnv } from '../../env.js';
import {
  ReceiptPublicKeyResponseSchema,
  ReceiptSignRequestSchema,
  ReceiptSignResponseSchema,
} from './schema.js';
import { ReceiptKeyUnavailableError, getReceiptPublicKey, signEvidenceHash } from './service.js';

export async function registerReceiptsRoutes(app: FastifyInstance, env: AppEnv): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    API_ROUTES.RECEIPTS_SIGN,
    {
      config: {
        rateLimit: {
          max: 15,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: ReceiptSignRequestSchema,
        response: {
          200: ReceiptSignResponseSchema,
          503: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        // Only the SHA-256 hash is received and signed; server stores nothing about it.
        const receipt = signEvidenceHash(request.body.hash, env.RECEIPT_PRIVATE_KEY);
        return reply.status(200).send(receipt);
      } catch (error) {
        if (error instanceof ReceiptKeyUnavailableError) {
          return reply.status(503).send({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: error.message,
            },
          });
        }
        throw error;
      }
    },
  );

  typedApp.get(
    API_ROUTES.RECEIPTS_PUBLIC_KEY,
    {
      schema: {
        response: {
          200: ReceiptPublicKeyResponseSchema,
          503: ApiErrorSchema,
        },
      },
    },
    async (_request, reply) => {
      try {
        return reply.status(200).send(getReceiptPublicKey(env.RECEIPT_PRIVATE_KEY));
      } catch (error) {
        if (error instanceof ReceiptKeyUnavailableError) {
          return reply.status(503).send({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: error.message,
            },
          });
        }
        throw error;
      }
    },
  );
}
