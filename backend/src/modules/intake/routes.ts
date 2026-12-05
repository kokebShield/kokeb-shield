import type { ApiError } from '@safe-path/shared';
import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import { createStaffGuard } from '../../plugins/auth.js';
import { createFeatureGuard } from '../../plugins/featureGuard.js';
import { InvalidPassportTransitionError } from '../passports/stateMachine.js';
import {
  PassportIdParamsSchema,
  PassportMessageItemSchema,
  PassportMessageListResponseSchema,
  StaffIntakeQuerySchema,
  StaffIntakeResponseSchema,
  StaffPassportMessageCreateRequestSchema,
  StaffPassportRedeemRequestSchema,
  StaffPassportRedeemResponseSchema,
  StaffPassportStatusUpdateRequestSchema,
  StaffPassportStatusUpdateResponseSchema,
} from './schema.js';
import {
  PassportForbiddenError,
  PassportGoneError,
  PassportNotFoundError,
  listStaffIntake,
  listStaffPassportMessages,
  redeemPassport,
  sendStaffPassportMessage,
  updateStaffPassportStatus,
} from './service.js';

class StaffCodeLimiter {
  private readonly hits = new Map<string, number[]>();

  isLimited(key: string, maxRequests: number, windowMs: number, nowMs = Date.now()): boolean {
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

export async function registerIntakeRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
  streamBus?: StaffStreamBus,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const codeLimiter = new StaffCodeLimiter();

  const redeemGuard = createStaffGuard(db, env, {
    permission: 'passport:redeem',
    requireCsrf: true,
  });
  const redeemFeatureGuard = createFeatureGuard(db, 'referral_passport');
  const intakeGuard = createStaffGuard(db, env, {
    permission: 'intake:read',
  });
  const statusGuard = createStaffGuard(db, env, {
    permission: 'passport:status:update',
    requireCsrf: true,
  });

  typedApp.post(
    API_ROUTES.STAFF_PASSPORT_REDEEM,
    {
      preHandler: [redeemGuard, redeemFeatureGuard],
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: StaffPassportRedeemRequestSchema,
        response: {
          200: StaffPassportRedeemResponseSchema,
          403: ApiErrorSchema,
          404: ApiErrorSchema,
          409: ApiErrorSchema,
          410: ApiErrorSchema,
          429: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const staff = request.staff!;
      const normalizedCode = request.body.code.toUpperCase();

      if (
        codeLimiter.isLimited(`staff:${staff.id}`, 20, 60_000) ||
        codeLimiter.isLimited(`code:${normalizedCode}`, 10, 60_000)
      ) {
        return reply.status(429).send({
          error: { code: 'RATE_LIMITED', message: 'Too many requests' },
        });
      }

      try {
        const redeemed = await redeemPassport(db, staff, normalizedCode, streamBus);
        return reply.status(200).send(redeemed);
      } catch (error) {
        if (error instanceof PassportNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: 'Passport not found' },
          });
        }
        if (error instanceof PassportForbiddenError) {
          return reply.status(403).send({
            error: { code: 'FORBIDDEN', message: 'Passport routed to another service' },
          });
        }
        if (error instanceof PassportGoneError) {
          return reply.status(410).send({
            error: { code: 'GONE', message: error.message },
          });
        }
        if (error instanceof InvalidPassportTransitionError) {
          return reply.status(409).send({
            error: { code: 'INVALID_TRANSITION', message: error.message },
          });
        }
        throw error;
      }
    },
  );

  typedApp.get(
    API_ROUTES.STAFF_INTAKE,
    {
      preHandler: intakeGuard,
      schema: {
        querystring: StaffIntakeQuerySchema,
        response: {
          200: StaffIntakeResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await listStaffIntake(db, request.staff!, request.query);
      return reply.status(200).send(result);
    },
  );

  typedApp.patch(
    API_ROUTES.STAFF_PASSPORT_STATUS,
    {
      preHandler: statusGuard,
      schema: {
        params: PassportIdParamsSchema,
        body: StaffPassportStatusUpdateRequestSchema,
        response: {
          200: StaffPassportStatusUpdateResponseSchema,
          403: ApiErrorSchema,
          404: ApiErrorSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const updated = await updateStaffPassportStatus(
          db,
          request.staff!,
          request.params.id,
          request.body.status,
          streamBus,
        );
        return reply.status(200).send(updated);
      } catch (error) {
        if (error instanceof PassportNotFoundError) {
          const err: ApiError = { error: { code: 'NOT_FOUND', message: 'Passport not found' } };
          return reply.status(404).send(err);
        }
        if (error instanceof PassportForbiddenError) {
          const err: ApiError = {
            error: { code: 'FORBIDDEN', message: 'Passport routed to another service' },
          };
          return reply.status(403).send(err);
        }
        if (error instanceof InvalidPassportTransitionError) {
          const err: ApiError = {
            error: { code: 'INVALID_TRANSITION', message: error.message },
          };
          return reply.status(409).send(err);
        }
        throw error;
      }
    },
  );

  typedApp.get(
    API_ROUTES.STAFF_PASSPORT_MESSAGES,
    {
      preHandler: intakeGuard,
      schema: {
        params: PassportIdParamsSchema,
        response: {
          200: PassportMessageListResponseSchema,
          403: ApiErrorSchema,
          404: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const list = await listStaffPassportMessages(db, request.staff!, request.params.id);
        return reply.status(200).send(list);
      } catch (error) {
        if (error instanceof PassportNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: 'Passport not found' },
          });
        }
        if (error instanceof PassportForbiddenError) {
          return reply.status(403).send({
            error: { code: 'FORBIDDEN', message: 'Passport routed to another service' },
          });
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.STAFF_PASSPORT_MESSAGES,
    {
      preHandler: statusGuard,
      schema: {
        params: PassportIdParamsSchema,
        body: StaffPassportMessageCreateRequestSchema,
        response: {
          201: PassportMessageItemSchema,
          403: ApiErrorSchema,
          404: ApiErrorSchema,
          410: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const created = await sendStaffPassportMessage(
          db,
          request.staff!,
          request.params.id,
          request.body,
          streamBus,
        );
        return reply.status(201).send(created);
      } catch (error) {
        if (error instanceof PassportNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: 'Passport not found' },
          });
        }
        if (error instanceof PassportForbiddenError) {
          return reply.status(403).send({
            error: { code: 'FORBIDDEN', message: 'Passport routed to another service' },
          });
        }
        if (error instanceof PassportGoneError) {
          return reply.status(410).send({
            error: { code: 'GONE', message: error.message },
          });
        }
        throw error;
      }
    },
  );
}
