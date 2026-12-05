import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import { createStaffGuard } from '../../plugins/auth.js';
import {
  AlertCreateRequestSchema,
  AlertCreateResponseSchema,
  AlertIdParamsSchema,
  AlertStatusUpdateRequestSchema,
  AlertStatusUpdateResponseSchema,
  StaffAlertsQuerySchema,
  StaffAlertsResponseSchema,
} from './schema.js';
import {
  AlertNotFoundError,
  createSimulatedAlert,
  listAlerts,
  updateAlertStatus,
} from './service.js';

export async function registerAlertsRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
  streamBus?: StaffStreamBus,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const readGuard = createStaffGuard(db, env, { permission: 'alerts:read' });
  const updateGuard = createStaffGuard(db, env, {
    permission: 'alerts:update',
    requireCsrf: true,
  });

  typedApp.post(
    API_ROUTES.ALERTS,
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: AlertCreateRequestSchema,
        response: {
          201: AlertCreateResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const alert = await createSimulatedAlert(db, request.body, streamBus);
      return reply.status(201).send(alert);
    },
  );

  typedApp.get(
    API_ROUTES.STAFF_ALERTS,
    {
      preHandler: readGuard,
      schema: {
        querystring: StaffAlertsQuerySchema,
        response: {
          200: StaffAlertsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const list = await listAlerts(db, request.query);
      return reply.status(200).send(list);
    },
  );

  typedApp.patch(
    API_ROUTES.STAFF_ALERT_STATUS,
    {
      preHandler: updateGuard,
      schema: {
        params: AlertIdParamsSchema,
        body: AlertStatusUpdateRequestSchema,
        response: {
          200: AlertStatusUpdateResponseSchema,
          404: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const updated = await updateAlertStatus(
          db,
          request.staff!,
          request.params.id,
          request.body.status,
        );
        return reply.status(200).send(updated);
      } catch (error) {
        if (error instanceof AlertNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: 'Alert not found' },
          });
        }
        throw error;
      }
    },
  );
}
