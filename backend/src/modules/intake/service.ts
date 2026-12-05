import type {
  ConsentScope,
  PassportMessageItem,
  PassportMessageListResponse,
  PassportMessageSender,
  PassportStatus,
  StaffIntakeQuery,
  StaffIntakeResponse,
  StaffPassportMessageCreateRequest,
  StaffPassportRedeemResponse,
  StaffPassportStatusUpdateResponse,
} from '@safe-path/shared';
import { and, asc, count, desc, eq, type SQL } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { passportEvents, passportMessages, passports } from '../../db/schema.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import type { AuthenticatedStaff } from '../../plugins/auth.js';
import { writeAuditLog } from '../audit/service.js';
import { assertValidPassportTransition } from '../passports/stateMachine.js';

export class PassportGoneError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PassportGoneError';
  }
}

export class PassportForbiddenError extends Error {
  constructor() {
    super('Passport is routed to another service');
    this.name = 'PassportForbiddenError';
  }
}

export class PassportNotFoundError extends Error {
  constructor() {
    super('Passport not found');
    this.name = 'PassportNotFoundError';
  }
}

export async function redeemPassport(
  db: DbClient,
  staff: AuthenticatedStaff,
  code: string,
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<StaffPassportRedeemResponse> {
  const rows = await db
    .select()
    .from(passports)
    .where(eq(passports.code, code.toUpperCase()))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new PassportNotFoundError();
  }

  if (staff.role !== 'admin' && row.routing !== staff.serviceId) {
    await writeAuditLog(db, {
      actorStaffId: staff.id,
      action: 'passport.redeem.denied',
      objectType: 'passport',
      objectId: row.id,
      at: now,
    });
    throw new PassportForbiddenError();
  }

  if (row.status === 'revoked') {
    throw new PassportGoneError('Passport revoked');
  }

  if (row.status === 'expired' || row.expires_at.getTime() <= now.getTime()) {
    if (row.status !== 'expired') {
      await db
        .update(passports)
        .set({ status: 'expired', ciphertext: null, iv: null, updated_at: now })
        .where(eq(passports.id, row.id));
    }
    throw new PassportGoneError('Passport expired');
  }

  assertValidPassportTransition(row.status as PassportStatus, 'redeemed');

  if (!row.ciphertext || !row.iv) {
    throw new PassportGoneError('Passport payload unavailable');
  }

  await db.transaction(async (tx) => {
    await tx
      .update(passports)
      .set({
        status: 'redeemed',
        updated_at: now,
      })
      .where(eq(passports.id, row.id));

    await tx.insert(passportEvents).values({
      passport_id: row.id,
      service_id: staff.serviceId,
      event: 'redeemed',
      at: now,
    });
  });

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: 'passport.redeemed',
    objectType: 'passport',
    objectId: row.id,
    at: now,
  });

  streamBus?.publish('passport.updated', {
    serviceId: row.routing,
    status: 'redeemed',
  });

  return {
    id: row.id,
    status: 'redeemed',
    ciphertext: row.ciphertext,
    iv: row.iv,
    scopes: row.scopes as ConsentScope[],
    routing: row.routing,
    createdAt: row.created_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
  };
}

export async function listStaffIntake(
  db: DbClient,
  staff: AuthenticatedStaff,
  query: StaffIntakeQuery,
): Promise<StaffIntakeResponse> {
  const conditions: SQL[] = [];

  if (staff.role !== 'admin') {
    conditions.push(eq(passports.routing, staff.serviceId));
  }
  if (query.status) {
    conditions.push(eq(passports.status, query.status));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  // Select metadata only — never ciphertext, iv, or code in queue listing.
  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: passports.id,
        status: passports.status,
        scopes: passports.scopes,
        routing: passports.routing,
        created_at: passports.created_at,
        expires_at: passports.expires_at,
      })
      .from(passports)
      .where(whereClause)
      .orderBy(desc(passports.created_at))
      .limit(query.limit)
      .offset(offset),
    db.select({ total: count() }).from(passports).where(whereClause),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      status: row.status as PassportStatus,
      scopes: row.scopes as ConsentScope[],
      routing: row.routing,
      createdAt: row.created_at.toISOString(),
      expiresAt: row.expires_at.toISOString(),
    })),
    total: Number(countRows[0]?.total ?? 0),
    page: query.page,
    limit: query.limit,
  };
}

export async function updateStaffPassportStatus(
  db: DbClient,
  staff: AuthenticatedStaff,
  passportId: string,
  nextStatus: PassportStatus,
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<StaffPassportStatusUpdateResponse> {
  const rows = await db.select().from(passports).where(eq(passports.id, passportId)).limit(1);
  const row = rows[0];
  if (!row) {
    throw new PassportNotFoundError();
  }

  if (staff.role !== 'admin' && row.routing !== staff.serviceId) {
    await writeAuditLog(db, {
      actorStaffId: staff.id,
      action: 'passport.status_update.denied',
      objectType: 'passport',
      objectId: row.id,
      at: now,
    });
    throw new PassportForbiddenError();
  }

  assertValidPassportTransition(row.status as PassportStatus, nextStatus);

  const shouldWipePayload = nextStatus === 'revoked' || nextStatus === 'expired';

  await db.transaction(async (tx) => {
    await tx
      .update(passports)
      .set({
        status: nextStatus,
        ...(shouldWipePayload ? { ciphertext: null, iv: null } : {}),
        updated_at: now,
      })
      .where(eq(passports.id, row.id));

    if (shouldWipePayload) {
      await tx.delete(passportMessages).where(eq(passportMessages.passport_id, row.id));
    }

    await tx.insert(passportEvents).values({
      passport_id: row.id,
      service_id: staff.serviceId,
      event: 'status_updated',
      at: now,
    });
  });

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: `passport.status.${nextStatus}`,
    objectType: 'passport',
    objectId: row.id,
    at: now,
  });

  streamBus?.publish('passport.updated', {
    serviceId: row.routing,
    status: nextStatus,
  });

  return {
    id: row.id,
    status: nextStatus,
    updatedAt: now.toISOString(),
  };
}

export async function listStaffPassportMessages(
  db: DbClient,
  staff: AuthenticatedStaff,
  passportId: string,
): Promise<PassportMessageListResponse> {
  const rows = await db.select().from(passports).where(eq(passports.id, passportId)).limit(1);
  const passport = rows[0];
  if (!passport) {
    throw new PassportNotFoundError();
  }

  if (staff.role !== 'admin' && passport.routing !== staff.serviceId) {
    throw new PassportForbiddenError();
  }

  const msgs = await db
    .select()
    .from(passportMessages)
    .where(eq(passportMessages.passport_id, passport.id))
    .orderBy(asc(passportMessages.created_at));

  return {
    items: msgs.map((msg) => ({
      id: msg.id,
      passportId: msg.passport_id,
      sender: msg.sender as PassportMessageSender,
      serviceId: msg.service_id,
      ciphertext: msg.ciphertext,
      iv: msg.iv,
      createdAt: msg.created_at.toISOString(),
    })),
  };
}

export async function sendStaffPassportMessage(
  db: DbClient,
  staff: AuthenticatedStaff,
  passportId: string,
  input: StaffPassportMessageCreateRequest,
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<PassportMessageItem> {
  const rows = await db.select().from(passports).where(eq(passports.id, passportId)).limit(1);
  const passport = rows[0];
  if (!passport) {
    throw new PassportNotFoundError();
  }

  if (staff.role !== 'admin' && passport.routing !== staff.serviceId) {
    await writeAuditLog(db, {
      actorStaffId: staff.id,
      action: 'passport.message.denied',
      objectType: 'passport',
      objectId: passport.id,
      at: now,
    });
    throw new PassportForbiddenError();
  }

  const currentStatus = passport.status as PassportStatus;
  if (currentStatus === 'revoked' || currentStatus === 'expired' || currentStatus === 'closed') {
    throw new PassportGoneError('Passport is closed, expired, or revoked');
  }

  const inserted = await db
    .insert(passportMessages)
    .values({
      passport_id: passport.id,
      sender: 'organization',
      service_id: staff.serviceId,
      ciphertext: input.ciphertext,
      iv: input.iv,
      created_at: now,
    })
    .returning();

  const created = inserted[0];
  if (!created) {
    throw new Error('Failed to store staff passport message');
  }

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: 'passport.message.sent',
    objectType: 'passport',
    objectId: passport.id,
    at: now,
  });

  streamBus?.publish('passport.updated', {
    serviceId: passport.routing,
    status: currentStatus,
  });

  return {
    id: created.id,
    passportId: created.passport_id,
    sender: created.sender as PassportMessageSender,
    serviceId: created.service_id,
    ciphertext: created.ciphertext,
    iv: created.iv,
    createdAt: created.created_at.toISOString(),
  };
}
