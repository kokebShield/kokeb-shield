import type { ApiError } from '@safe-path/shared';
import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import {
  PassportCreateRequestSchema,
  PassportCreateResponseSchema,
  PassportIdParamsSchema,
  PassportMessageItemSchema,
  PassportMessageListRequestSchema,
  PassportMessageListResponseSchema,
  PassportMessageSendRequestSchema,
  PassportRevokeRequestSchema,
  PassportRevokeResponseSchema,
  PassportStatusRequestSchema,
  PassportStatusResponseSchema,
} from './schema.js';
import {
  PassportRoutingError,
  checkPassportStatus,
  createPassport,
  listPassportMessagesForSurvivor,
  revokePassport,
  sendPassportMessageFromSurvivor,
} from './service.js';
import { InvalidPassportTransitionError } from './stateMachine.js';

export interface PassportRouteOptions {
  codeGenerator?: () => string;
  rateLimitMax?: number;
  streamBus?: StaffStreamBus;
}

class CodeRateLimiter {
  private readonly hits = new Map<string, number[]>();

  isLimited(code: string, maxRequests: number, windowMs: number, nowMs = Date.now()): boolean {
    const key = code.toUpperCase();
    const cutoff = nowMs - windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      this.hits.set(key, recent);
      return true;
    }
    recent.push(nowMs);
    this.hits.set(key, recent);
    return false;
  }
}

export async function registerPassportsRoutes(
  app: FastifyInstance,
  db: DbClient,
  options: PassportRouteOptions = {},
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const rateMax = options.rateLimitMax ?? 10;
  const codeLimiter = new CodeRateLimiter();

  typedApp.post(
    API_ROUTES.PASSPORTS,
    {
      bodyLimit: 64 * 1024,
      config: {
        rateLimit: {
          max: rateMax,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: PassportCreateRequestSchema,
        response: {
          201: PassportCreateResponseSchema,
          400: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const created = await createPassport(
          db,
          request.body,
          options.codeGenerator ? { codeGenerator: options.codeGenerator } : {},
        );
        return reply.status(201).send(created);
      } catch (error) {
        if (error instanceof PassportRoutingError) {
          const body: ApiError = {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Invalid routing service',
            },
          };
          return reply.status(400).send(body);
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.PASSPORT_STATUS,
    {
      bodyLimit: 16 * 1024,
      config: {
        rateLimit: {
          max: rateMax,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: PassportStatusRequestSchema,
        response: {
          200: PassportStatusResponseSchema,
          401: ApiErrorSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      if (codeLimiter.isLimited(request.body.code, rateMax, 60_000)) {
        const rateErr: ApiError = {
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests',
          },
        };
        return reply.status(429).send(rateErr);
      }

      const result = await checkPassportStatus(db, request.body);
      if (!result) {
        const authErr: ApiError = {
          error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid passport credentials',
          },
        };
        return reply.status(401).send(authErr);
      }

      return reply.status(200).send(result);
    },
  );

  typedApp.delete(
    API_ROUTES.PASSPORT_BY_ID,
    {
      bodyLimit: 16 * 1024,
      config: {
        rateLimit: {
          max: rateMax,
          timeWindow: '1 minute',
        },
      },
      schema: {
        params: PassportIdParamsSchema,
        body: PassportRevokeRequestSchema,
        response: {
          200: PassportRevokeResponseSchema,
          401: ApiErrorSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const revoked = await revokePassport(db, request.params.id, request.body.revokeToken);
        if (!revoked) {
          const authErr: ApiError = {
            error: {
              code: 'UNAUTHORIZED',
              message: 'Invalid passport credentials',
            },
          };
          return reply.status(401).send(authErr);
        }
        return reply.status(200).send(revoked);
      } catch (error) {
        if (error instanceof InvalidPassportTransitionError) {
          const conflictErr: ApiError = {
            error: {
              code: 'INVALID_TRANSITION',
              message: 'Passport can no longer be revoked',
            },
          };
          return reply.status(409).send(conflictErr);
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.PASSPORT_MESSAGES_LIST,
    {
      bodyLimit: 16 * 1024,
      config: {
        rateLimit: {
          max: rateMax * 3,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: PassportMessageListRequestSchema,
        response: {
          200: PassportMessageListResponseSchema,
          401: ApiErrorSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      if (codeLimiter.isLimited(request.body.code, rateMax * 3, 60_000)) {
        return reply.status(429).send({
          error: { code: 'RATE_LIMITED', message: 'Too many requests' },
        });
      }

      const list = await listPassportMessagesForSurvivor(db, request.body);
      if (!list) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Invalid passport credentials' },
        });
      }

      return reply.status(200).send(list);
    },
  );

  typedApp.post(
    API_ROUTES.PASSPORT_MESSAGES,
    {
      bodyLimit: 64 * 1024,
      config: {
        rateLimit: {
          max: rateMax * 2,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: PassportMessageSendRequestSchema,
        response: {
          201: PassportMessageItemSchema,
          401: ApiErrorSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      if (codeLimiter.isLimited(request.body.code, rateMax * 2, 60_000)) {
        return reply.status(429).send({
          error: { code: 'RATE_LIMITED', message: 'Too many requests' },
        });
      }

      const created = await sendPassportMessageFromSurvivor(db, request.body, options.streamBus);
      if (!created) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Invalid passport credentials' },
        });
      }

      return reply.status(201).send(created);
    },
  );
}
