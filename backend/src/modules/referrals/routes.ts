import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import { createStaffGuard } from '../../plugins/auth.js';
import { PassportForbiddenError, PassportNotFoundError } from '../intake/service.js';
import { InvalidPassportTransitionError } from '../passports/stateMachine.js';
import {
  ReferralCreateRequestSchema,
  ReferralIdParamsSchema,
  ReferralListResponseSchema,
  ReferralResponseSchema,
  ReferralStatusUpdateRequestSchema,
  ReferralStatusUpdateResponseSchema,
} from './schema.js';
import {
  InvalidReferralTransitionError,
  ReferralForbiddenError,
  ReferralNotFoundError,
  ReferralValidationError,
  createReferral,
  listReferrals,
  updateReferralStatus,
} from './service.js';

export async function registerReferralsRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
  streamBus?: StaffStreamBus,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const readGuard = createStaffGuard(db, env, {
    permission: 'intake:read',
  });
  const createGuard = createStaffGuard(db, env, {
    permission: 'referral:create',
    requireCsrf: true,
  });
  const updateGuard = createStaffGuard(db, env, {
    permission: 'referral:update',
    requireCsrf: true,
  });

  typedApp.get(
    API_ROUTES.STAFF_REFERRALS,
    {
      preHandler: readGuard,
      schema: {
        response: {
          200: ReferralListResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const list = await listReferrals(db, request.staff!);
      return reply.status(200).send(list);
    },
  );

  typedApp.post(
    API_ROUTES.STAFF_REFERRALS,
    {
      preHandler: createGuard,
      schema: {
        body: ReferralCreateRequestSchema,
        response: {
          201: ReferralResponseSchema,
          400: ApiErrorSchema,
          403: ApiErrorSchema,
          404: ApiErrorSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const referral = await createReferral(
          db,
          request.staff!,
          request.body.passportId,
          request.body.toServiceId,
          streamBus,
        );
        return reply.status(201).send(referral);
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
        if (error instanceof ReferralValidationError) {
          return reply.status(400).send({
            error: { code: 'VALIDATION_ERROR', message: error.message },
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

  typedApp.patch(
    API_ROUTES.STAFF_REFERRAL_STATUS,
    {
      preHandler: updateGuard,
      schema: {
        params: ReferralIdParamsSchema,
        body: ReferralStatusUpdateRequestSchema,
        response: {
          200: ReferralStatusUpdateResponseSchema,
          403: ApiErrorSchema,
          404: ApiErrorSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const updated = await updateReferralStatus(
          db,
          request.staff!,
          request.params.id,
          request.body.status,
          streamBus,
        );
        return reply.status(200).send(updated);
      } catch (error) {
        if (error instanceof ReferralNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: 'Referral not found' },
          });
        }
        if (error instanceof ReferralForbiddenError) {
          return reply.status(403).send({
            error: {
              code: 'FORBIDDEN',
              message: 'Only the receiving service can update this referral',
            },
          });
        }
        if (error instanceof InvalidReferralTransitionError) {
          return reply.status(409).send({
            error: { code: 'INVALID_TRANSITION', message: error.message },
          });
        }
        throw error;
      }
    },
  );
}
