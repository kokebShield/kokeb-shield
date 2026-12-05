import type {
  CapacityStatus,
  Language,
  Service,
  ServiceCreateRequest,
  ServiceType,
  ServiceUpdateRequest,
  StaffAdminCreateUserRequest,
  StaffAdminCreateUserResponse,
  StaffAdminUpdateUserRequest,
  StaffAdminUpdateUserResponse,
  StaffAdminUserSummary,
  StaffAdminUsersResponse,
  StaffRole,
} from '@safe-path/shared';
import { asc, eq } from 'drizzle-orm';
import { generateSecret } from 'otplib';
import type { DbClient } from '../../db/client.js';
import { services, sessions, staffUsers } from '../../db/schema.js';
import { encryptAes256Gcm, hashSecretArgon2id } from '../../lib/crypto.js';
import type { AuthenticatedStaff } from '../../plugins/auth.js';
import { writeAuditLog } from '../audit/service.js';

export class AdminValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminValidationError';
  }
}

export class AdminConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminConflictError';
  }
}

export class AdminNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminNotFoundError';
  }
}

function buildOtpAuthUri(email: string, secret: string): string {
  const label = encodeURIComponent(`Safe Path:${email}`);
  const issuer = encodeURIComponent('Safe Path');
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}`;
}

function mapStaffSummary(row: typeof staffUsers.$inferSelect): StaffAdminUserSummary {
  return {
    id: row.id,
    serviceId: row.service_id,
    role: row.role as StaffRole,
    email: row.email,
    active: row.active,
    lockedUntil: row.locked_until ? row.locked_until.toISOString() : null,
    mfaLockedUntil: row.mfa_locked_until ? row.mfa_locked_until.toISOString() : null,
    createdAt: row.created_at.toISOString(),
  };
}

function mapServiceRow(row: typeof services.$inferSelect): Service {
  return {
    id: row.id,
    type: row.type as ServiceType,
    names: row.names,
    region: row.region,
    zone: row.zone,
    woreda: row.woreda,
    landmark: row.landmark,
    phone_public: row.phone_public,
    hours: row.hours,
    languages: row.languages as Language[],
    female_staff: row.female_staff,
    accessibility: row.accessibility,
    capacity_status: row.capacity_status as CapacityStatus,
    source: row.source,
    verified_by: row.verified_by,
    verified_at: row.verified_at ? row.verified_at.toISOString() : null,
    synthetic: row.synthetic,
    content_ids: row.content_ids,
  };
}

export async function listStaffUsersAdmin(db: DbClient): Promise<StaffAdminUsersResponse> {
  const rows = await db.select().from(staffUsers).orderBy(asc(staffUsers.email));
  return {
    items: rows.map(mapStaffSummary),
  };
}

export async function createStaffUserAdmin(
  db: DbClient,
  actor: AuthenticatedStaff,
  input: StaffAdminCreateUserRequest,
  appEncryptionKey: string,
  now: Date = new Date(),
): Promise<StaffAdminCreateUserResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const [svcRows, existingUsers] = await Promise.all([
    db.select({ id: services.id }).from(services).where(eq(services.id, input.serviceId)).limit(1),
    db
      .select({ id: staffUsers.id })
      .from(staffUsers)
      .where(eq(staffUsers.email, normalizedEmail))
      .limit(1),
  ]);

  if (svcRows.length === 0) {
    throw new AdminValidationError('Target service not found');
  }
  if (existingUsers.length > 0) {
    throw new AdminConflictError('A staff account with that email already exists');
  }

  const passwordHash = await hashSecretArgon2id(input.password);
  const totpSecret = generateSecret();
  const totpSecretEnc = encryptAes256Gcm(totpSecret, appEncryptionKey);

  const inserted = await db
    .insert(staffUsers)
    .values({
      email: normalizedEmail,
      role: input.role,
      service_id: input.serviceId,
      password_hash: passwordHash,
      totp_secret_enc: totpSecretEnc,
      active: true,
      created_at: now,
    })
    .returning();

  const created = inserted[0];
  if (!created) {
    throw new Error('Failed to create staff user');
  }

  await writeAuditLog(db, {
    actorStaffId: actor.id,
    action: 'admin.staff.created',
    objectType: 'staff_user',
    objectId: created.id,
    at: now,
  });

  return {
    user: mapStaffSummary(created),
    totpSecret,
    otpauthUri: buildOtpAuthUri(normalizedEmail, totpSecret),
  };
}

export async function updateStaffUserAdmin(
  db: DbClient,
  actor: AuthenticatedStaff,
  userId: string,
  input: StaffAdminUpdateUserRequest,
  appEncryptionKey: string,
  now: Date = new Date(),
): Promise<StaffAdminUpdateUserResponse> {
  const existingRows = await db.select().from(staffUsers).where(eq(staffUsers.id, userId)).limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new AdminNotFoundError('Staff user not found');
  }

  let newTotpSecret: string | undefined;
  let newTotpEnc: string | undefined;
  if (input.rotateTotp) {
    newTotpSecret = generateSecret();
    newTotpEnc = encryptAes256Gcm(newTotpSecret, appEncryptionKey);
  }

  const newPasswordHash = input.resetPassword
    ? await hashSecretArgon2id(input.resetPassword)
    : undefined;

  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .update(staffUsers)
      .set({
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.unlock
          ? {
              failed_attempts: 0,
              locked_until: null,
              mfa_failed_attempts: 0,
              mfa_locked_until: null,
            }
          : {}),
        ...(newPasswordHash ? { password_hash: newPasswordHash } : {}),
        ...(newTotpEnc ? { totp_secret_enc: newTotpEnc } : {}),
      })
      .where(eq(staffUsers.id, existing.id))
      .returning();

    if (input.active === false) {
      await tx.delete(sessions).where(eq(sessions.staff_id, existing.id));
    }

    return rows[0];
  });

  if (!updated) {
    throw new AdminNotFoundError('Staff user not found');
  }

  await writeAuditLog(db, {
    actorStaffId: actor.id,
    action: 'admin.staff.updated',
    objectType: 'staff_user',
    objectId: updated.id,
    at: now,
  });

  return {
    user: mapStaffSummary(updated),
    ...(newTotpSecret
      ? {
          totpSecret: newTotpSecret,
          otpauthUri: buildOtpAuthUri(updated.email, newTotpSecret),
        }
      : {}),
  };
}

export async function createServiceAdmin(
  db: DbClient,
  actor: AuthenticatedStaff,
  input: ServiceCreateRequest,
  now: Date = new Date(),
): Promise<Service> {
  const existing = await db
    .select({ id: services.id })
    .from(services)
    .where(eq(services.id, input.id))
    .limit(1);
  if (existing.length > 0) {
    throw new AdminConflictError('A service with this ID already exists');
  }

  const rows = await db
    .insert(services)
    .values({
      id: input.id,
      type: input.type,
      names: input.names,
      region: input.region,
      zone: input.zone,
      woreda: input.woreda,
      landmark: input.landmark,
      phone_public: input.phone_public,
      hours: input.hours,
      languages: input.languages,
      female_staff: input.female_staff,
      accessibility: input.accessibility,
      capacity_status: input.capacity_status,
      source: input.source,
      synthetic: input.synthetic,
      content_ids: input.content_ids,
      verified_by: input.verified ? actor.email : null,
      verified_at: input.verified ? now : null,
      created_at: now,
      updated_at: now,
    })
    .returning();

  const created = rows[0];
  if (!created) {
    throw new Error('Failed to create service');
  }

  await writeAuditLog(db, {
    actorStaffId: actor.id,
    action: 'admin.service.created',
    objectType: 'service',
    objectId: created.id,
    at: now,
  });

  return mapServiceRow(created);
}

export async function updateServiceAdmin(
  db: DbClient,
  actor: AuthenticatedStaff,
  serviceId: string,
  input: ServiceUpdateRequest,
  now: Date = new Date(),
): Promise<Service> {
  const verificationPatch =
    input.verified === true
      ? { verified_by: actor.email, verified_at: now }
      : input.verified === false
        ? { verified_by: null, verified_at: null }
        : {};

  const rows = await db
    .update(services)
    .set({
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.names !== undefined ? { names: input.names } : {}),
      ...(input.region !== undefined ? { region: input.region } : {}),
      ...(input.zone !== undefined ? { zone: input.zone } : {}),
      ...(input.woreda !== undefined ? { woreda: input.woreda } : {}),
      ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
      ...(input.phone_public !== undefined ? { phone_public: input.phone_public } : {}),
      ...(input.hours !== undefined ? { hours: input.hours } : {}),
      ...(input.languages !== undefined ? { languages: input.languages } : {}),
      ...(input.female_staff !== undefined ? { female_staff: input.female_staff } : {}),
      ...(input.accessibility !== undefined ? { accessibility: input.accessibility } : {}),
      ...(input.capacity_status !== undefined ? { capacity_status: input.capacity_status } : {}),
      ...(input.source !== undefined ? { source: input.source } : {}),
      ...(input.synthetic !== undefined ? { synthetic: input.synthetic } : {}),
      ...(input.content_ids !== undefined ? { content_ids: input.content_ids } : {}),
      ...verificationPatch,
      updated_at: now,
    })
    .where(eq(services.id, serviceId))
    .returning();

  const updated = rows[0];
  if (!updated) {
    throw new AdminNotFoundError('Service not found');
  }

  await writeAuditLog(db, {
    actorStaffId: actor.id,
    action: 'admin.service.updated',
    objectType: 'service',
    objectId: updated.id,
    at: now,
  });

  return mapServiceRow(updated);
}
