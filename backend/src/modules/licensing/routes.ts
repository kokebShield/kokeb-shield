import {
  API_ROUTES,
  ApiErrorSchema,
  CreateOrganizationRequestSchema,
  ExtendLicenceRequestSchema,
  OrgStatusUpdateRequestSchema,
  OrganizationDetailSchema,
  OrganizationSummarySchema,
  PlanSchema,
  FeatureSchema,
  ToggleFeatureRequestSchema,
  UpsertPlanRequestSchema,
} from '@safe-path/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { DbClient } from '../../db/client.js';
import type { AppEnv } from '../../env.js';
import { createStaffGuard } from '../../plugins/auth.js';
import {
  LicensingConflictError,
  LicensingNotFoundError,
  LicensingValidationError,
  createOrganizationAdmin,
  extendLicenceAdmin,
  getOrganizationDetail,
  listOrganizationsAdmin,
  listPlansAndFeatures,
  toggleLicenceFeatureAdmin,
  toggleOrganizationStatusAdmin,
  upsertPlanAdmin,
} from './service.js';

export async function registerLicensingRoutes(
  app: FastifyInstance,
  db: DbClient,
  env: AppEnv,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const adminRead = createStaffGuard(db, env, { permission: 'staff:manage' });
  const adminWrite = createStaffGuard(db, env, { permission: 'staff:manage', requireCsrf: true });
  const orgRead = createStaffGuard(db, env, { requireMfa: true });

  // Admin: list organizations
  typedApp.get(
    API_ROUTES.ADMIN_ORGANIZATIONS,
    {
      preHandler: adminRead,
      schema: {
        response: { 200: z.object({ organizations: z.array(OrganizationSummarySchema) }) },
      },
    },
    async (_req, reply) => {
      const organizations = await listOrganizationsAdmin(db);
      return reply.status(200).send({ organizations });
    },
  );

  // Admin: register organization + temp org_user password
  typedApp.post(
    API_ROUTES.ADMIN_ORGANIZATIONS,
    {
      preHandler: adminWrite,
      schema: {
        body: CreateOrganizationRequestSchema,
        response: {
          201: z.object({
            organization: OrganizationSummarySchema,
            temporaryPassword: z.string(),
            totpSecret: z.string(),
          }),
          400: ApiErrorSchema,
          409: ApiErrorSchema,
        },
      },
    },
    async (req, reply) => {
      try {
        const result = await createOrganizationAdmin(
          db,
          req.staff!.id,
          req.body,
          env.APP_ENCRYPTION_KEY,
        );
        return reply.status(201).send(result);
      } catch (err) {
        if (err instanceof LicensingConflictError) {
          return reply.status(409).send({ error: { code: 'CONFLICT', message: err.message } });
        }
        if (err instanceof LicensingValidationError) {
          return reply
            .status(400)
            .send({ error: { code: 'VALIDATION_ERROR', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: organization detail
  typedApp.get(
    API_ROUTES.ADMIN_ORGANIZATION_BY_ID,
    {
      preHandler: adminRead,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        response: { 200: OrganizationDetailSchema, 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        const detail = await getOrganizationDetail(db, req.params.id);
        return reply.status(200).send(detail);
      } catch (err) {
        if (err instanceof LicensingNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: suspend / reactivate organization
  typedApp.patch(
    API_ROUTES.ADMIN_ORGANIZATION_STATUS,
    {
      preHandler: adminWrite,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: OrgStatusUpdateRequestSchema,
        response: { 200: z.object({ ok: z.literal(true) }), 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        await toggleOrganizationStatusAdmin(
          db,
          req.staff!.id,
          req.params.id,
          req.body.status,
          req.body.reason,
        );
        return reply.status(200).send({ ok: true });
      } catch (err) {
        if (err instanceof LicensingNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: extend licence
  typedApp.post(
    API_ROUTES.ADMIN_ORGANIZATION_EXTEND,
    {
      preHandler: adminWrite,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: ExtendLicenceRequestSchema,
        response: { 200: z.object({ endsAt: z.string() }), 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        const nextEndsAt = await extendLicenceAdmin(
          db,
          req.staff!.id,
          req.params.id,
          req.body.days,
          req.body.reason,
        );
        return reply.status(200).send({ endsAt: nextEndsAt.toISOString() });
      } catch (err) {
        if (err instanceof LicensingNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: toggle single feature with required reason
  typedApp.patch(
    API_ROUTES.ADMIN_ORGANIZATION_FEATURE,
    {
      preHandler: adminWrite,
      schema: {
        params: z.object({ id: z.string().uuid(), featureKey: z.string().min(1) }),
        body: ToggleFeatureRequestSchema,
        response: { 200: z.object({ ok: z.literal(true) }), 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        await toggleLicenceFeatureAdmin(
          db,
          req.staff!.id,
          req.params.id,
          req.params.featureKey,
          req.body.enabled,
          req.body.reason,
        );
        return reply.status(200).send({ ok: true });
      } catch (err) {
        if (err instanceof LicensingNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Admin: plans & features
  typedApp.get(
    API_ROUTES.ADMIN_PLANS,
    {
      preHandler: adminRead,
      schema: {
        response: {
          200: z.object({ plans: z.array(PlanSchema), features: z.array(FeatureSchema) }),
        },
      },
    },
    async (_req, reply) => {
      const result = await listPlansAndFeatures(db);
      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    API_ROUTES.ADMIN_PLANS,
    {
      preHandler: adminWrite,
      schema: {
        body: UpsertPlanRequestSchema,
        response: { 200: z.object({ plan: PlanSchema }), 400: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      try {
        const plan = await upsertPlanAdmin(db, req.staff!.id, req.body);
        return reply.status(200).send({ plan });
      } catch (err) {
        if (err instanceof LicensingValidationError) {
          return reply
            .status(400)
            .send({ error: { code: 'VALIDATION_ERROR', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Organization: view own licence, features, and payment history
  typedApp.get(
    API_ROUTES.ORG_LICENCE,
    {
      preHandler: orgRead,
      schema: {
        response: { 200: OrganizationDetailSchema, 403: ApiErrorSchema, 404: ApiErrorSchema },
      },
    },
    async (req, reply) => {
      const orgId = req.staff?.organizationId;
      if (!orgId) {
        return reply.status(403).send({
          error: { code: 'FORBIDDEN', message: 'Account is not linked to an organization' },
        });
      }
      try {
        const detail = await getOrganizationDetail(db, orgId);
        return reply.status(200).send(detail);
      } catch (err) {
        if (err instanceof LicensingNotFoundError) {
          return reply.status(404).send({ error: { code: 'NOT_FOUND', message: err.message } });
        }
        throw err;
      }
    },
  );

  // Organization: list active plans
  typedApp.get(
    API_ROUTES.ORG_PLANS,
    {
      preHandler: orgRead,
      schema: {
        response: {
          200: z.object({ plans: z.array(PlanSchema), features: z.array(FeatureSchema) }),
        },
      },
    },
    async (_req, reply) => {
      const result = await listPlansAndFeatures(db);
      return reply.status(200).send({
        plans: result.plans.filter((p) => p.active),
        features: result.features,
      });
    },
  );
}
