import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import { createStaffGuard } from '../../plugins/auth.js';
import {
  ServiceCreateRequestSchema,
  ServiceDetailResponseSchema,
  ServiceIdParamsSchema,
  ServiceUpdateRequestSchema,
  StaffAdminCreateUserRequestSchema,
  StaffAdminCreateUserResponseSchema,
  StaffAdminUpdateUserRequestSchema,
  StaffAdminUpdateUserResponseSchema,
  StaffAdminUserIdParamsSchema,
  StaffAdminUsersResponseSchema,
} from './schema.js';
import {
  AdminConflictError,
  AdminNotFoundError,
  AdminValidationError,
  createServiceAdmin,
  createStaffUserAdmin,
  listStaffUsersAdmin,
  updateServiceAdmin,
  updateStaffUserAdmin,
} from './service.js';

export async function registerAdminRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const readUsersGuard = createStaffGuard(db, env, { permission: 'staff:manage' });
  const writeUsersGuard = createStaffGuard(db, env, {
    permission: 'staff:manage',
    requireCsrf: true,
  });
  const writeServicesGuard = createStaffGuard(db, env, {
    permission: 'service:manage',
    requireCsrf: true,
  });

  typedApp.get(
    API_ROUTES.STAFF_ADMIN_USERS,
    {
      preHandler: readUsersGuard,
      schema: {
        response: {
          200: StaffAdminUsersResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const result = await listStaffUsersAdmin(db);
      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    API_ROUTES.STAFF_ADMIN_USERS,
    {
      preHandler: writeUsersGuard,
      schema: {
        body: StaffAdminCreateUserRequestSchema,
        response: {
          201: StaffAdminCreateUserResponseSchema,
          400: ApiErrorSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const created = await createStaffUserAdmin(
          db,
          request.staff!,
          request.body,
          env.APP_ENCRYPTION_KEY,
        );
        return reply.status(201).send(created);
      } catch (error) {
        if (error instanceof AdminValidationError) {
          return reply.status(400).send({
            error: { code: 'VALIDATION_ERROR', message: error.message },
          });
        }
        if (error instanceof AdminConflictError) {
          return reply.status(409).send({
            error: { code: 'CONFLICT', message: error.message },
          });
        }
        throw error;
      }
    },
  );

  typedApp.patch(
    API_ROUTES.STAFF_ADMIN_USER_BY_ID,
    {
      preHandler: writeUsersGuard,
      schema: {
        params: StaffAdminUserIdParamsSchema,
        body: StaffAdminUpdateUserRequestSchema,
        response: {
          200: StaffAdminUpdateUserResponseSchema,
          404: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const updated = await updateStaffUserAdmin(
          db,
          request.staff!,
          request.params.id,
          request.body,
          env.APP_ENCRYPTION_KEY,
        );
        return reply.status(200).send(updated);
      } catch (error) {
        if (error instanceof AdminNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: error.message },
          });
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.STAFF_ADMIN_SERVICES,
    {
      preHandler: writeServicesGuard,
      schema: {
        body: ServiceCreateRequestSchema,
        response: {
          201: ServiceDetailResponseSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const service = await createServiceAdmin(db, request.staff!, request.body);
        return reply.status(201).send({ service });
      } catch (error) {
        if (error instanceof AdminConflictError) {
          return reply.status(409).send({
            error: { code: 'CONFLICT', message: error.message },
          });
        }
        throw error;
      }
    },
  );

  typedApp.patch(
    API_ROUTES.STAFF_ADMIN_SERVICE_BY_ID,
    {
      preHandler: writeServicesGuard,
      schema: {
        params: ServiceIdParamsSchema,
        body: ServiceUpdateRequestSchema,
        response: {
          200: ServiceDetailResponseSchema,
          404: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const service = await updateServiceAdmin(
          db,
          request.staff!,
          request.params.id,
          request.body,
        );
        return reply.status(200).send({ service });
      } catch (error) {
        if (error instanceof AdminNotFoundError) {
          return reply.status(404).send({
            error: { code: 'NOT_FOUND', message: error.message },
          });
        }
        throw error;
      }
    },
  );
}
