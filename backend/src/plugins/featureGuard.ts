import type { ApiError } from '@safe-path/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DbClient } from '../db/client.js';
import { hasFeature } from '../modules/licensing/service.js';

/**
 * Reusable backend feature-gating middleware.
 * Enforces feature entitlement for organization-linked accounts.
 * Admin accounts and legacy non-org service accounts bypass org-licence gating.
 */
export function createFeatureGuard(db: DbClient, featureKey: string) {
  return async function featureGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const staff = request.staff;
    if (!staff) {
      const err: ApiError = {
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      };
      return reply.status(401).send(err);
    }
    if (staff.role === 'admin' || !staff.organizationId) {
      return;
    }

    const allowed = await hasFeature(db, staff.organizationId, featureKey);
    if (!allowed) {
      const err: ApiError = {
        error: {
          code: 'FORBIDDEN',
          message: `Feature "${featureKey}" is locked. Activate with your Partner Licence.`,
        },
      };
      return reply.status(403).send(err);
    }
  };
}
