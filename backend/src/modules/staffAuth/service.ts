import type {
  AuthRegisterOrganizationRequest,
  CapacityStatus,
  Language,
  Service,
  ServiceType,
  StaffProfile,
  StaffRole,
} from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import type { DbClient } from '../../db/client.js';
import { services, sessions, staffUsers } from '../../db/schema.js';
import {
  decryptAes256Gcm,
  encryptAes256Gcm,
  hashSecretArgon2id,
  randomTokenBase64Url,
  sha256Hex,
  verifySecretArgon2id,
} from '../../lib/crypto.js';
import { writeAuditLog } from '../audit/service.js';
import { expireOverdueLicences } from '../licensing/service.js';

export const PRE_MFA_TTL_MS = 10 * 60 * 1000;
export const SESSION_TTL_MS = 4 * 60 * 60 * 1000;
export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const LOCKOUT_THRESHOLD = 5;
const BASE_LOCKOUT_MS = 30 * 1000;
const MAX_LOCKOUT_MS = 15 * 60 * 1000;

export class AccountLockedError extends Error {
  constructor() {
    super('Account temporarily locked');
    this.name = 'AccountLockedError';
  }
}

export interface LoginResult {
  staff: StaffProfile;
  sessionToken: string;
  expiresAt: Date;
}

function computeLockoutDurationMs(failedAttempts: number): number {
  const exponent = Math.max(0, failedAttempts - LOCKOUT_THRESHOLD);
  return Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * 2 ** exponent);
}

export async function loginStaff(
  db: DbClient,
  email: string,
  password: string,
  now: Date = new Date(),
  mfaRequired = true,
): Promise<LoginResult | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.email, normalizedEmail))
    .limit(1);

  const user = rows[0];
  if (!user) {
    await verifySecretArgon2id(null, password);
    await writeAuditLog(db, {
      actorStaffId: null,
      action: 'auth.login.failed',
      objectType: 'staff_user',
      objectId: 'unknown',
      at: now,
    });
    return null;
  }

  if (!user.active) {
    await verifySecretArgon2id(null, password);
    await writeAuditLog(db, {
      actorStaffId: user.id,
      action: 'auth.login.inactive',
      objectType: 'staff_user',
      objectId: user.id,
      at: now,
    });
    return null;
  }

  if (user.locked_until && user.locked_until.getTime() > now.getTime()) {
    await verifySecretArgon2id(null, password);
    await writeAuditLog(db, {
      actorStaffId: user.id,
      action: 'auth.login.locked',
      objectType: 'staff_user',
      objectId: user.id,
      at: now,
    });
    throw new AccountLockedError();
  }

  const passwordValid = await verifySecretArgon2id(user.password_hash, password);
  if (!passwordValid) {
    const nextAttempts = user.failed_attempts + 1;
    const lockedUntil =
      nextAttempts >= LOCKOUT_THRESHOLD
        ? new Date(now.getTime() + computeLockoutDurationMs(nextAttempts))
        : null;

    await db
      .update(staffUsers)
      .set({
        failed_attempts: nextAttempts,
        locked_until: lockedUntil,
      })
      .where(eq(staffUsers.id, user.id));

    await writeAuditLog(db, {
      actorStaffId: user.id,
      action: lockedUntil ? 'auth.login.locked' : 'auth.login.failed',
      objectType: 'staff_user',
      objectId: user.id,
      at: now,
    });

    if (lockedUntil) {
      throw new AccountLockedError();
    }
    return null;
  }

  await db
    .update(staffUsers)
    .set({
      failed_attempts: 0,
      locked_until: null,
    })
    .where(eq(staffUsers.id, user.id));

  const sessionToken = randomTokenBase64Url(32);
  const tokenHash = sha256Hex(sessionToken);
  const expiresAt = new Date(now.getTime() + (mfaRequired ? PRE_MFA_TTL_MS : SESSION_TTL_MS));
  const mfaVerified = !mfaRequired;

  await db.insert(sessions).values({
    token_hash: tokenHash,
    staff_id: user.id,
    mfa_verified: mfaVerified,
    last_active_at: now,
    expires_at: expiresAt,
    created_at: now,
  });

  if (user.organization_id) {
    await expireOverdueLicences(db, now);
  }

  await writeAuditLog(db, {
    actorStaffId: user.id,
    action: 'auth.login.success',
    objectType: 'staff_user',
    objectId: user.id,
    at: now,
  });

  return {
    staff: {
      id: user.id,
      serviceId: user.service_id,
      organizationId: user.organization_id,
      role: user.role as StaffRole,
      email: user.email,
      mfaVerified,
      mustChangePassword: user.must_change_password,
    },
    sessionToken,
    expiresAt,
  };
}

export async function verifyStaffMfa(
  db: DbClient,
  staffId: string,
  oldSessionTokenHash: string,
  totpCode: string,
  appEncryptionKey: string,
  now: Date = new Date(),
): Promise<LoginResult | null> {
  const rows = await db.select().from(staffUsers).where(eq(staffUsers.id, staffId)).limit(1);
  const user = rows[0];
  if (!user || !user.active) {
    return null;
  }

  if (user.mfa_locked_until && user.mfa_locked_until.getTime() > now.getTime()) {
    await writeAuditLog(db, {
      actorStaffId: user.id,
      action: 'auth.mfa.locked',
      objectType: 'staff_user',
      objectId: user.id,
      at: now,
    });
    throw new AccountLockedError();
  }

  const secret = decryptAes256Gcm(user.totp_secret_enc, appEncryptionKey);
  const result = await verifyTotp({ secret, token: totpCode, epochTolerance: 30 });

  if (!result.valid) {
    const nextAttempts = user.mfa_failed_attempts + 1;
    const lockedUntil =
      nextAttempts >= LOCKOUT_THRESHOLD
        ? new Date(now.getTime() + computeLockoutDurationMs(nextAttempts))
        : null;

    await db
      .update(staffUsers)
      .set({
        mfa_failed_attempts: nextAttempts,
        mfa_locked_until: lockedUntil,
      })
      .where(eq(staffUsers.id, user.id));

    await writeAuditLog(db, {
      actorStaffId: user.id,
      action: lockedUntil ? 'auth.mfa.locked' : 'auth.mfa.failed',
      objectType: 'staff_user',
      objectId: user.id,
      at: now,
    });

    if (lockedUntil) {
      throw new AccountLockedError();
    }
    return null;
  }

  const newSessionToken = randomTokenBase64Url(32);
  const newTokenHash = sha256Hex(newSessionToken);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  // Rotate session token immediately upon MFA verification and reset MFA lockout counters.
  await db.transaction(async (tx) => {
    await tx
      .update(staffUsers)
      .set({
        mfa_failed_attempts: 0,
        mfa_locked_until: null,
      })
      .where(eq(staffUsers.id, user.id));
    await tx.delete(sessions).where(eq(sessions.token_hash, oldSessionTokenHash));
    await tx.insert(sessions).values({
      token_hash: newTokenHash,
      staff_id: user.id,
      mfa_verified: true,
      last_active_at: now,
      expires_at: expiresAt,
      created_at: now,
    });
  });

  await writeAuditLog(db, {
    actorStaffId: user.id,
    action: 'auth.mfa.success',
    objectType: 'staff_user',
    objectId: user.id,
    at: now,
  });

  return {
    staff: {
      id: user.id,
      serviceId: user.service_id,
      organizationId: user.organization_id,
      role: user.role as StaffRole,
      email: user.email,
      mfaVerified: true,
      mustChangePassword: user.must_change_password,
    },
    sessionToken: newSessionToken,
    expiresAt,
  };
}

export async function changeStaffPassword(
  db: DbClient,
  staffId: string,
  currentPassword: string,
  newPassword: string,
  now: Date = new Date(),
): Promise<boolean> {
  const rows = await db.select().from(staffUsers).where(eq(staffUsers.id, staffId)).limit(1);
  const user = rows[0];
  if (!user || !user.active) {
    return false;
  }
  const ok = await verifySecretArgon2id(user.password_hash, currentPassword);
  if (!ok) {
    return false;
  }
  const newHash = await hashSecretArgon2id(newPassword);
  await db
    .update(staffUsers)
    .set({
      password_hash: newHash,
      must_change_password: false,
    })
    .where(eq(staffUsers.id, user.id));

  await writeAuditLog(db, {
    actorStaffId: user.id,
    action: 'auth.password_changed',
    objectType: 'staff_user',
    objectId: user.id,
    at: now,
  });
  return true;
}

export async function logoutStaff(
  db: DbClient,
  staffId: string,
  sessionTokenHash: string,
  now: Date = new Date(),
): Promise<void> {
  await db.delete(sessions).where(eq(sessions.token_hash, sessionTokenHash));
  await writeAuditLog(db, {
    actorStaffId: staffId,
    action: 'auth.logout',
    objectType: 'staff_user',
    objectId: staffId,
    at: now,
  });
}

export class RegistrationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegistrationConflictError';
  }
}

export interface RegisterOrganizationResult {
  service: Service;
  staff: StaffProfile;
  mfaRequired: boolean;
  totpSecret?: string;
  otpauthUri?: string;
  sessionToken?: string;
  expiresAt?: Date;
}

export async function registerOrganizationAndStaff(
  db: DbClient,
  input: AuthRegisterOrganizationRequest,
  appEncryptionKey: string,
  mfaRequired: boolean,
  now: Date = new Date(),
): Promise<RegisterOrganizationResult> {
  const normalizedServiceId = input.serviceId.trim().toLowerCase();
  const normalizedEmail = input.email.trim().toLowerCase();

  const [existingService] = await db
    .select({ id: services.id })
    .from(services)
    .where(eq(services.id, normalizedServiceId))
    .limit(1);
  if (existingService) {
    throw new RegistrationConflictError('An organization with this service ID already exists');
  }

  const [existingUser] = await db
    .select({ id: staffUsers.id })
    .from(staffUsers)
    .where(eq(staffUsers.email, normalizedEmail))
    .limit(1);
  if (existingUser) {
    throw new RegistrationConflictError('A staff account with this email already exists');
  }

  const passwordHash = await hashSecretArgon2id(input.password);
  const totpSecret = generateSecret();
  const totpSecretEnc = encryptAes256Gcm(totpSecret, appEncryptionKey);
  const otpauthUri = generateURI({
    issuer: 'SafePath',
    label: normalizedEmail,
    secret: totpSecret,
  });

  const orgName = input.organizationName.trim();
  const sessionToken = mfaRequired ? undefined : randomTokenBase64Url(32);
  const expiresAt = mfaRequired ? undefined : new Date(now.getTime() + SESSION_TTL_MS);

  const created = await db.transaction(async (tx) => {
    const [svcRow] = await tx
      .insert(services)
      .values({
        id: normalizedServiceId,
        type: input.serviceType,
        names: {
          en: orgName,
          am: orgName,
          om: orgName,
          ti: orgName,
        },
        region: input.region.trim(),
        zone: input.zone.trim(),
        woreda: input.woreda.trim(),
        landmark: 'Partner intake desk',
        phone_public: input.phonePublic.trim(),
        hours: input.hours.trim(),
        languages: input.languages,
        female_staff: input.femaleStaff,
        accessibility: [],
        capacity_status: 'available',
        source: 'ORG_SELF_REGISTERED',
        verified_by: null,
        verified_at: null,
        synthetic: false,
        content_ids: [],
      })
      .returning();

    const [staffRow] = await tx
      .insert(staffUsers)
      .values({
        email: normalizedEmail,
        role: input.role,
        service_id: normalizedServiceId,
        password_hash: passwordHash,
        totp_secret_enc: totpSecretEnc,
        active: true,
      })
      .returning();

    if (sessionToken && expiresAt) {
      await tx.insert(sessions).values({
        token_hash: sha256Hex(sessionToken),
        staff_id: staffRow!.id,
        mfa_verified: true,
        last_active_at: now,
        expires_at: expiresAt,
        created_at: now,
      });
    }

    return { svcRow: svcRow!, staffRow: staffRow! };
  });

  await writeAuditLog(db, {
    actorStaffId: created.staffRow.id,
    action: 'org.registered',
    objectType: 'service',
    objectId: normalizedServiceId,
    at: now,
  });

  const service: Service = {
    id: created.svcRow.id,
    type: created.svcRow.type as ServiceType,
    names: created.svcRow.names,
    region: created.svcRow.region,
    zone: created.svcRow.zone,
    woreda: created.svcRow.woreda,
    landmark: created.svcRow.landmark,
    phone_public: created.svcRow.phone_public,
    hours: created.svcRow.hours,
    languages: created.svcRow.languages as Language[],
    female_staff: created.svcRow.female_staff,
    accessibility: created.svcRow.accessibility,
    capacity_status: created.svcRow.capacity_status as CapacityStatus,
    source: created.svcRow.source,
    verified_by: created.svcRow.verified_by,
    verified_at: created.svcRow.verified_at ? created.svcRow.verified_at.toISOString() : null,
    synthetic: created.svcRow.synthetic,
    content_ids: created.svcRow.content_ids,
  };

  return {
    service,
    staff: {
      id: created.staffRow.id,
      serviceId: created.staffRow.service_id,
      role: created.staffRow.role as StaffRole,
      email: created.staffRow.email,
      mfaVerified: !mfaRequired,
    },
    mfaRequired,
    ...(mfaRequired ? { totpSecret, otpauthUri } : {}),
    ...(sessionToken && expiresAt ? { sessionToken, expiresAt } : {}),
  };
}
