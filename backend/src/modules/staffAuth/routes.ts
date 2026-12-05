import type { ApiError } from '@safe-path/shared';
import { API_ROUTES, ApiErrorSchema } from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import {
  clearStaffSessionCookie,
  createCsrfGuard,
  createStaffGuard,
  setStaffSessionCookie,
} from '../../plugins/auth.js';
import {
  AuthChangePasswordRequestSchema,
  AuthLoginRequestSchema,
  AuthLoginResponseSchema,
  AuthLogoutResponseSchema,
  AuthMeResponseSchema,
  AuthMfaRequestSchema,
  AuthMfaResponseSchema,
  AuthRegisterOrganizationRequestSchema,
  AuthRegisterOrganizationResponseSchema,
} from './schema.js';
import {
  AccountLockedError,
  RegistrationConflictError,
  changeStaffPassword,
  loginStaff,
  logoutStaff,
  registerOrganizationAndStaff,
  verifyStaffMfa,
} from './service.js';

export interface StaffAuthRouteOptions {
  rateLimitMax?: number;
  now?: () => Date;
}

export async function registerStaffAuthRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
  options: StaffAuthRouteOptions = {},
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const rateMax = options.rateLimitMax ?? 10;
  const getNow = options.now ?? (() => new Date());

  const csrfGuard = createCsrfGuard(env);
  const preMfaGuard = createStaffGuard(db, env, {
    requireMfa: false,
    requireCsrf: true,
    now: getNow,
  });
  const mfaLogoutGuard = createStaffGuard(db, env, {
    requireMfa: false,
    requireCsrf: true,
    now: getNow,
  });
  const meGuard = createStaffGuard(db, env, {
    requireMfa: false,
    requireCsrf: false,
    now: getNow,
  });

  typedApp.post(
    API_ROUTES.AUTH_LOGIN,
    {
      preHandler: csrfGuard,
      config: {
        rateLimit: {
          max: rateMax,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: AuthLoginRequestSchema,
        response: {
          200: AuthLoginResponseSchema,
          401: ApiErrorSchema,
          423: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const mfaRequired = env.STAFF_MFA_REQUIRED;
        const result = await loginStaff(
          db,
          request.body.email,
          request.body.password,
          getNow(),
          mfaRequired,
        );
        if (!result) {
          const authErr: ApiError = {
            error: {
              code: 'UNAUTHORIZED',
              message: 'Invalid credentials',
            },
          };
          return reply.status(401).send(authErr);
        }

        setStaffSessionCookie(reply, env, result.sessionToken, result.expiresAt);
        return reply.status(200).send({
          mfaRequired,
          staff: result.staff,
        });
      } catch (error) {
        if (error instanceof AccountLockedError) {
          const lockErr: ApiError = {
            error: {
              code: 'ACCOUNT_LOCKED',
              message: 'Account temporarily locked',
            },
          };
          return reply.status(423).send(lockErr);
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.AUTH_MFA,
    {
      preHandler: preMfaGuard,
      config: {
        rateLimit: {
          max: rateMax,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: AuthMfaRequestSchema,
        response: {
          200: AuthMfaResponseSchema,
          401: ApiErrorSchema,
          423: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const staff = request.staff;
      if (!staff) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        });
      }

      try {
        const verified = await verifyStaffMfa(
          db,
          staff.id,
          staff.sessionTokenHash,
          request.body.code,
          env.APP_ENCRYPTION_KEY,
          getNow(),
        );

        if (!verified) {
          return reply.status(401).send({
            error: { code: 'UNAUTHORIZED', message: 'Invalid verification code' },
          });
        }

        setStaffSessionCookie(reply, env, verified.sessionToken, verified.expiresAt);
        return reply.status(200).send({
          authenticated: true,
          staff: verified.staff,
        });
      } catch (error) {
        if (error instanceof AccountLockedError) {
          return reply.status(423).send({
            error: { code: 'ACCOUNT_LOCKED', message: 'Account temporarily locked' },
          });
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.AUTH_LOGOUT,
    {
      preHandler: mfaLogoutGuard,
      schema: {
        response: {
          200: AuthLogoutResponseSchema,
          401: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const staff = request.staff;
      if (!staff) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        });
      }

      await logoutStaff(db, staff.id, staff.sessionTokenHash, getNow());
      clearStaffSessionCookie(reply, env);
      return reply.status(200).send({ ok: true });
    },
  );

  typedApp.get(
    API_ROUTES.AUTH_ME,
    {
      preHandler: meGuard,
      schema: {
        response: {
          200: AuthMeResponseSchema,
          401: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const staff = request.staff;
      if (!staff) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        });
      }

      return reply.status(200).send({
        staff: {
          id: staff.id,
          serviceId: staff.serviceId,
          role: staff.role,
          email: staff.email,
          mfaVerified: staff.mfaVerified,
        },
      });
    },
  );

  typedApp.post(
    API_ROUTES.AUTH_REGISTER_ORG,
    {
      preHandler: csrfGuard,
      config: {
        rateLimit: {
          max: rateMax,
          timeWindow: '1 minute',
        },
      },
      schema: {
        body: AuthRegisterOrganizationRequestSchema,
        response: {
          201: AuthRegisterOrganizationResponseSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await registerOrganizationAndStaff(
          db,
          request.body,
          env.APP_ENCRYPTION_KEY,
          env.STAFF_MFA_REQUIRED,
          getNow(),
        );
        if (result.sessionToken && result.expiresAt) {
          setStaffSessionCookie(reply, env, result.sessionToken, result.expiresAt);
        }
        return reply.status(201).send({
          service: result.service,
          staff: result.staff,
          mfaRequired: result.mfaRequired,
          ...(result.totpSecret ? { totpSecret: result.totpSecret } : {}),
          ...(result.otpauthUri ? { otpauthUri: result.otpauthUri } : {}),
        });
      } catch (error) {
        if (error instanceof RegistrationConflictError) {
          return reply.status(409).send({
            error: { code: 'CONFLICT', message: error.message },
          });
        }
        throw error;
      }
    },
  );

  typedApp.post(
    API_ROUTES.AUTH_CHANGE_PASSWORD,
    {
      preHandler: mfaLogoutGuard,
      config: { rateLimit: { max: rateMax, timeWindow: '1 minute' } },
      schema: {
        body: AuthChangePasswordRequestSchema,
        response: {
          200: AuthLogoutResponseSchema,
          401: ApiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const ok = await changeStaffPassword(
        db,
        request.staff!.id,
        request.body.currentPassword,
        request.body.newPassword,
        getNow(),
      );
      if (!ok) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Current password is incorrect' },
        });
      }
      return reply.status(200).send({ ok: true });
    },
  );
}
