import fastifyCookie from '@fastify/cookie';
import type { ApiError, StaffProfile, StaffRole } from '@safe-path/shared';
import { STAFF_CSRF_HEADER, STAFF_SESSION_COOKIE_NAME } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { DbClient } from '../db/client.js';
import { sessions, staffUsers } from '../db/schema.js';
import type { AppEnv } from '../env.js';
import { sha256Hex } from '../lib/crypto.js';
import { writeAuditLog } from '../modules/audit/service.js';
import { hasStaffPermission, type StaffPermission } from '../modules/staffAuth/rbac.js';
import { SESSION_IDLE_TIMEOUT_MS } from '../modules/staffAuth/service.js';

export interface AuthenticatedStaff extends StaffProfile {
  sessionTokenHash: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    staff?: AuthenticatedStaff;
  }
}

export async function registerCookiePlugin(app: FastifyInstance): Promise<void> {
  await app.register(fastifyCookie);
}

export function setStaffSessionCookie(
  reply: FastifyReply,
  env: AppEnv,
  token: string,
  expiresAt: Date,
): void {
  void reply.setCookie(STAFF_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    expires: expiresAt,
  });
}

export function clearStaffSessionCookie(reply: FastifyReply, env: AppEnv): void {
  void reply.clearCookie(STAFF_SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });
}

function isOriginAllowed(origin: string | undefined, allowedOrigins: readonly string[]): boolean {
  if (!origin) {
    return false;
  }
  return allowedOrigins.includes(origin);
}

function readHeaderValue(
  headers: FastifyRequest['headers'],
  targetName: string,
): string | undefined {
  const lowerTarget = targetName.toLowerCase();
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === lowerTarget) {
      return typeof value === 'string' ? value : undefined;
    }
  }
  return undefined;
}

function readCookieValue(
  cookies: FastifyRequest['cookies'] | undefined,
  cookieName: string,
): string | undefined {
  if (!cookies) {
    return undefined;
  }
  for (const [name, value] of Object.entries(cookies)) {
    if (name === cookieName && typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

export function createCsrfGuard(env: AppEnv) {
  return async function csrfGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const origin = request.headers.origin;
    const csrfHeader = readHeaderValue(request.headers, STAFF_CSRF_HEADER);

    if (
      !isOriginAllowed(origin, env.CORS_ORIGINS) ||
      !csrfHeader ||
      csrfHeader.trim().length === 0
    ) {
      const errBody: ApiError = {
        error: {
          code: 'FORBIDDEN',
          message: 'CSRF validation failed',
        },
      };
      return reply.status(403).send(errBody);
    }
  };
}

export interface StaffGuardOptions {
  requireMfa?: boolean;
  permission?: StaffPermission;
  requireCsrf?: boolean;
  now?: () => Date;
}

export function createStaffGuard(db: DbClient, env: AppEnv, options: StaffGuardOptions = {}) {
  const requireMfa = options.requireMfa ?? true;
  const requireCsrf = options.requireCsrf ?? false;
  const getNow = options.now ?? (() => new Date());

  return async function staffGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (requireCsrf) {
      const origin = request.headers.origin;
      const csrfHeader = readHeaderValue(request.headers, STAFF_CSRF_HEADER);
      if (
        !isOriginAllowed(origin, env.CORS_ORIGINS) ||
        !csrfHeader ||
        csrfHeader.trim().length === 0
      ) {
        const errBody: ApiError = {
          error: {
            code: 'FORBIDDEN',
            message: 'CSRF validation failed',
          },
        };
        return reply.status(403).send(errBody);
      }
    }

    const rawToken = readCookieValue(request.cookies, STAFF_SESSION_COOKIE_NAME);
    if (!rawToken) {
      const errBody: ApiError = {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      };
      return reply.status(401).send(errBody);
    }

    const tokenHash = sha256Hex(rawToken);
    const now = getNow();

    const rows = await db
      .select({
        token_hash: sessions.token_hash,
        staff_id: sessions.staff_id,
        mfa_verified: sessions.mfa_verified,
        last_active_at: sessions.last_active_at,
        expires_at: sessions.expires_at,
        service_id: staffUsers.service_id,
        organization_id: staffUsers.organization_id,
        must_change_password: staffUsers.must_change_password,
        role: staffUsers.role,
        email: staffUsers.email,
        active: staffUsers.active,
      })
      .from(sessions)
      .innerJoin(staffUsers, eq(sessions.staff_id, staffUsers.id))
      .where(eq(sessions.token_hash, tokenHash))
      .limit(1);

    const sessionRow = rows[0];
    if (!sessionRow) {
      const errBody: ApiError = {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      };
      return reply.status(401).send(errBody);
    }

    if (!sessionRow.active) {
      await db.delete(sessions).where(eq(sessions.token_hash, tokenHash));
      clearStaffSessionCookie(reply, env);
      const errBody: ApiError = {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Account disabled',
        },
      };
      return reply.status(401).send(errBody);
    }

    const isExpired = sessionRow.expires_at.getTime() <= now.getTime();
    const isIdle = now.getTime() - sessionRow.last_active_at.getTime() > SESSION_IDLE_TIMEOUT_MS;

    if (isExpired || isIdle) {
      await db.delete(sessions).where(eq(sessions.token_hash, tokenHash));
      clearStaffSessionCookie(reply, env);
      const errBody: ApiError = {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Session expired',
        },
      };
      return reply.status(401).send(errBody);
    }

    await db
      .update(sessions)
      .set({ last_active_at: now })
      .where(eq(sessions.token_hash, tokenHash));

    const staff: AuthenticatedStaff = {
      id: sessionRow.staff_id,
      serviceId: sessionRow.service_id,
      organizationId: sessionRow.organization_id,
      role: sessionRow.role as StaffRole,
      email: sessionRow.email,
      mfaVerified: sessionRow.mfa_verified,
      mustChangePassword: sessionRow.must_change_password,
      sessionTokenHash: sessionRow.token_hash,
    };

    request.staff = staff;

    if (requireMfa && !staff.mfaVerified) {
      const mfaErr: ApiError = {
        error: {
          code: 'MFA_REQUIRED',
          message: 'Multi-factor authentication required',
        },
      };
      return reply.status(403).send(mfaErr);
    }

    if (options.permission && !hasStaffPermission(staff.role, options.permission)) {
      await writeAuditLog(db, {
        actorStaffId: staff.id,
        action: 'auth.rbac.denied',
        objectType: 'permission',
        objectId: options.permission,
        at: now,
      });

      const forbiddenErr: ApiError = {
        error: {
          code: 'FORBIDDEN',
          message: 'Insufficient permissions',
        },
      };
      return reply.status(403).send(forbiddenErr);
    }
  };
}
