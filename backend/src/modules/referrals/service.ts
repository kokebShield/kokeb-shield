import type {
  PassportStatus,
  ReferralListResponse,
  ReferralResponse,
  ReferralStatus,
  ReferralStatusUpdateResponse,
} from '@safe-path/shared';
import { desc, eq, or } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { passportEvents, passports, referrals, services } from '../../db/schema.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import type { AuthenticatedStaff } from '../../plugins/auth.js';
import { writeAuditLog } from '../audit/service.js';
import { PassportForbiddenError, PassportNotFoundError } from '../intake/service.js';
import { assertValidPassportTransition } from '../passports/stateMachine.js';

export class ReferralValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReferralValidationError';
  }
}

export async function createReferral(
  db: DbClient,
  staff: AuthenticatedStaff,
  passportId: string,
  toServiceId: string,
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<ReferralResponse> {
  const [passportRows, targetServiceRows] = await Promise.all([
    db.select().from(passports).where(eq(passports.id, passportId)).limit(1),
    db.select({ id: services.id }).from(services).where(eq(services.id, toServiceId)).limit(1),
  ]);

  const passport = passportRows[0];
  if (!passport) {
    throw new PassportNotFoundError();
  }

  if (staff.role !== 'admin' && passport.routing !== staff.serviceId) {
    await writeAuditLog(db, {
      actorStaffId: staff.id,
      action: 'referral.create.denied',
      objectType: 'passport',
      objectId: passport.id,
      at: now,
    });
    throw new PassportForbiddenError();
  }

  if (targetServiceRows.length === 0) {
    throw new ReferralValidationError('Target service not found');
  }

  if (passport.routing === toServiceId) {
    throw new ReferralValidationError('Target service must differ from current service');
  }

  assertValidPassportTransition(passport.status as PassportStatus, 'referred');

  const inserted = await db.transaction(async (tx) => {
    const refRows = await tx
      .insert(referrals)
      .values({
        passport_id: passport.id,
        from_service_id: passport.routing,
        to_service_id: toServiceId,
        status: 'pending',
        created_at: now,
        updated_at: now,
      })
      .returning();

    const ref = refRows[0];
    if (!ref) {
      throw new Error('Failed to insert referral');
    }

    await tx
      .update(passports)
      .set({
        routing: toServiceId,
        status: 'referred',
        updated_at: now,
      })
      .where(eq(passports.id, passport.id));

    await tx.insert(passportEvents).values({
      passport_id: passport.id,
      service_id: toServiceId,
      event: 'referred',
      at: now,
    });

    return ref;
  });

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: 'referral.created',
    objectType: 'referral',
    objectId: inserted.id,
    at: now,
  });

  streamBus?.publish('referral.created', {
    serviceId: toServiceId,
    status: 'referred',
  });

  return {
    id: inserted.id,
    passportId: inserted.passport_id,
    fromServiceId: inserted.from_service_id,
    toServiceId: inserted.to_service_id,
    status: inserted.status as ReferralStatus,
    createdAt: inserted.created_at.toISOString(),
  };
}

export class ReferralNotFoundError extends Error {
  constructor() {
    super('Referral not found');
    this.name = 'ReferralNotFoundError';
  }
}

export class ReferralForbiddenError extends Error {
  constructor() {
    super('Referral belongs to another service');
    this.name = 'ReferralForbiddenError';
  }
}

export class InvalidReferralTransitionError extends Error {
  constructor(fromStatus: string, toStatus: string) {
    super(`Invalid referral transition from ${fromStatus} to ${toStatus}`);
    this.name = 'InvalidReferralTransitionError';
  }
}

const ALLOWED_REFERRAL_TRANSITIONS = new Map<ReferralStatus, ReadonlySet<ReferralStatus>>([
  ['pending', new Set(['accepted', 'declined'])],
  ['accepted', new Set(['completed'])],
  ['declined', new Set()],
  ['completed', new Set()],
]);

export async function listReferrals(
  db: DbClient,
  staff: AuthenticatedStaff,
): Promise<ReferralListResponse> {
  const rows =
    staff.role === 'admin'
      ? await db.select().from(referrals).orderBy(desc(referrals.created_at)).limit(100)
      : await db
          .select()
          .from(referrals)
          .where(
            or(
              eq(referrals.from_service_id, staff.serviceId),
              eq(referrals.to_service_id, staff.serviceId),
            ),
          )
          .orderBy(desc(referrals.created_at))
          .limit(100);

  return {
    items: rows.map((row) => ({
      id: row.id,
      passportId: row.passport_id,
      fromServiceId: row.from_service_id,
      toServiceId: row.to_service_id,
      status: row.status as ReferralStatus,
      createdAt: row.created_at.toISOString(),
    })),
  };
}

export async function updateReferralStatus(
  db: DbClient,
  staff: AuthenticatedStaff,
  referralId: string,
  nextStatus: 'accepted' | 'declined' | 'completed',
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<ReferralStatusUpdateResponse> {
  const rows = await db.select().from(referrals).where(eq(referrals.id, referralId)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new ReferralNotFoundError();
  }

  if (staff.role !== 'admin' && existing.to_service_id !== staff.serviceId) {
    await writeAuditLog(db, {
      actorStaffId: staff.id,
      action: 'referral.update.denied',
      objectType: 'referral',
      objectId: existing.id,
      at: now,
    });
    throw new ReferralForbiddenError();
  }

  const currentStatus = existing.status as ReferralStatus;
  if (!ALLOWED_REFERRAL_TRANSITIONS.get(currentStatus)?.has(nextStatus)) {
    throw new InvalidReferralTransitionError(currentStatus, nextStatus);
  }

  let passportUpdatedStatus: PassportStatus | null = null;

  await db.transaction(async (tx) => {
    await tx
      .update(referrals)
      .set({
        status: nextStatus,
        updated_at: now,
      })
      .where(eq(referrals.id, existing.id));

    if (nextStatus === 'accepted') {
      const passportRows = await tx
        .select({ id: passports.id, status: passports.status })
        .from(passports)
        .where(eq(passports.id, existing.passport_id))
        .limit(1);
      const passport = passportRows[0];
      if (passport && passport.status === 'referred') {
        await tx
          .update(passports)
          .set({ status: 'accepted', updated_at: now })
          .where(eq(passports.id, passport.id));
        await tx.insert(passportEvents).values({
          passport_id: passport.id,
          service_id: existing.to_service_id,
          event: 'status_updated',
          at: now,
        });
        passportUpdatedStatus = 'accepted';
      }
    }
  });

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: `referral.${nextStatus}`,
    objectType: 'referral',
    objectId: existing.id,
    at: now,
  });

  if (passportUpdatedStatus) {
    streamBus?.publish('passport.updated', {
      serviceId: existing.to_service_id,
      status: passportUpdatedStatus,
    });
  }

  return {
    id: existing.id,
    passportId: existing.passport_id,
    fromServiceId: existing.from_service_id,
    toServiceId: existing.to_service_id,
    status: nextStatus,
    updatedAt: now.toISOString(),
  };
}
