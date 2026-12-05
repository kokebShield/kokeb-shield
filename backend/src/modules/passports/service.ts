import type {
  PassportCreateRequest,
  PassportCreateResponse,
  PassportMessageItem,
  PassportMessageListRequest,
  PassportMessageListResponse,
  PassportMessageSendRequest,
  PassportMessageSender,
  PassportRevokeResponse,
  PassportStatus,
  PassportStatusRequest,
  PassportStatusResponse,
} from '@safe-path/shared';
import { PASSPORT_TTL_HOURS } from '@safe-path/shared';
import { asc, eq } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { passportEvents, passportMessages, passports, services } from '../../db/schema.js';
import { generatePassportCode } from '../../lib/codes.js';
import {
  constantTimeEqualHex,
  hashSecretArgon2id,
  randomTokenBase64Url,
  sha256Hex,
  verifySecretArgon2id,
} from '../../lib/crypto.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import { assertValidPassportTransition } from './stateMachine.js';

const DUMMY_SHA256_HEX = '0'.repeat(64);

export class PassportRoutingError extends Error {
  constructor() {
    super('Invalid routing service');
    this.name = 'PassportRoutingError';
  }
}

export interface CreatePassportDeps {
  codeGenerator?: () => string;
  now?: Date;
}

function isUniqueCodeViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  return err.code === '23505' || err.cause?.code === '23505';
}

export async function createPassport(
  db: DbClient,
  input: PassportCreateRequest,
  deps: CreatePassportDeps = {},
): Promise<PassportCreateResponse> {
  const targetService = await db
    .select({ id: services.id })
    .from(services)
    .where(eq(services.id, input.routing))
    .limit(1);

  if (targetService.length === 0) {
    throw new PassportRoutingError();
  }

  const now = deps.now ?? new Date();
  const expiresAt = new Date(now.getTime() + PASSPORT_TTL_HOURS * 60 * 60 * 1000);
  const revokeToken = randomTokenBase64Url(32);
  const revokeTokenHash = sha256Hex(revokeToken);
  const codeWordHash = input.codeWord ? await hashSecretArgon2id(input.codeWord) : null;
  const makeCode = deps.codeGenerator ?? (() => generatePassportCode());

  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = makeCode();
    try {
      const inserted = await db.transaction(async (tx) => {
        const rows = await tx
          .insert(passports)
          .values({
            code,
            ciphertext: input.ciphertext,
            iv: input.iv,
            scopes: input.scopes,
            routing: input.routing,
            status: 'issued',
            code_word_hash: codeWordHash,
            revoke_token_hash: revokeTokenHash,
            created_at: now,
            updated_at: now,
            expires_at: expiresAt,
          })
          .returning({
            id: passports.id,
            code: passports.code,
            expires_at: passports.expires_at,
          });

        const created = rows[0];
        if (!created) {
          throw new Error('Failed to insert passport');
        }

        await tx.insert(passportEvents).values({
          passport_id: created.id,
          service_id: input.routing,
          event: 'issued',
          at: now,
        });

        return created;
      });

      return {
        id: inserted.id,
        code: inserted.code,
        expiresAt: inserted.expires_at.toISOString(),
        revokeToken,
      };
    } catch (error) {
      if (isUniqueCodeViolation(error) && attempt < maxAttempts - 1) {
        continue;
      }
      throw error;
    }
  }

  throw new Error('Exhausted unique passport code generation retries');
}

async function findAndAuthenticatePassport(
  db: DbClient,
  input: PassportStatusRequest,
): Promise<typeof passports.$inferSelect | null> {
  const rows = await db
    .select()
    .from(passports)
    .where(eq(passports.code, input.code.toUpperCase()))
    .limit(1);

  const row = rows[0];

  let authorized = false;
  if (input.revokeToken) {
    const candidateHash = sha256Hex(input.revokeToken);
    const matches = constantTimeEqualHex(row?.revoke_token_hash ?? DUMMY_SHA256_HEX, candidateHash);
    authorized = Boolean(row && matches);
  } else if (input.codeWord) {
    const verified = await verifySecretArgon2id(row?.code_word_hash ?? null, input.codeWord);
    authorized = Boolean(row?.code_word_hash && verified);
  }

  if (!row || !authorized) {
    return null;
  }

  return row;
}

export async function checkPassportStatus(
  db: DbClient,
  input: PassportStatusRequest,
  now: Date = new Date(),
): Promise<PassportStatusResponse | null> {
  const row = await findAndAuthenticatePassport(db, input);
  if (!row) {
    return null;
  }

  let currentStatus = row.status as PassportStatus;
  let updatedAt = row.updated_at;

  if (
    row.expires_at.getTime() <= now.getTime() &&
    currentStatus !== 'expired' &&
    currentStatus !== 'revoked' &&
    currentStatus !== 'closed'
  ) {
    await db.transaction(async (tx) => {
      await tx
        .update(passports)
        .set({
          status: 'expired',
          ciphertext: null,
          iv: null,
          updated_at: now,
        })
        .where(eq(passports.id, row.id));

      await tx.delete(passportMessages).where(eq(passportMessages.passport_id, row.id));

      await tx.insert(passportEvents).values({
        passport_id: row.id,
        service_id: row.routing,
        event: 'expired',
        at: now,
      });
    });

    currentStatus = 'expired';
    updatedAt = now;
  } else {
    await db.insert(passportEvents).values({
      passport_id: row.id,
      service_id: row.routing,
      event: 'status_checked',
      at: now,
    });
  }

  return {
    status: currentStatus,
    expiresAt: row.expires_at.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export async function revokePassport(
  db: DbClient,
  id: string,
  revokeToken: string,
  now: Date = new Date(),
): Promise<PassportRevokeResponse | null> {
  const rows = await db.select().from(passports).where(eq(passports.id, id)).limit(1);
  const row = rows[0];
  const candidateHash = sha256Hex(revokeToken);
  const matches = constantTimeEqualHex(row?.revoke_token_hash ?? DUMMY_SHA256_HEX, candidateHash);

  if (!row || !matches) {
    return null;
  }

  const currentStatus = row.status as PassportStatus;
  if (currentStatus === 'revoked') {
    return {
      id: row.id,
      status: 'revoked',
      revokedAt: row.updated_at.toISOString(),
    };
  }

  assertValidPassportTransition(currentStatus, 'revoked');

  await db.transaction(async (tx) => {
    await tx
      .update(passports)
      .set({
        status: 'revoked',
        ciphertext: null,
        iv: null,
        updated_at: now,
      })
      .where(eq(passports.id, row.id));

    await tx.delete(passportMessages).where(eq(passportMessages.passport_id, row.id));

    await tx.insert(passportEvents).values({
      passport_id: row.id,
      service_id: row.routing,
      event: 'revoked',
      at: now,
    });
  });

  return {
    id: row.id,
    status: 'revoked',
    revokedAt: now.toISOString(),
  };
}

function mapPassportMessageRow(row: typeof passportMessages.$inferSelect): PassportMessageItem {
  return {
    id: row.id,
    passportId: row.passport_id,
    sender: row.sender as PassportMessageSender,
    serviceId: row.service_id,
    ciphertext: row.ciphertext,
    iv: row.iv,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listPassportMessagesForSurvivor(
  db: DbClient,
  input: PassportMessageListRequest,
  now: Date = new Date(),
): Promise<PassportMessageListResponse | null> {
  const row = await findAndAuthenticatePassport(db, input);
  if (!row) {
    return null;
  }

  const currentStatus = row.status as PassportStatus;
  if (currentStatus === 'revoked' || currentStatus === 'expired' || currentStatus === 'closed') {
    return null;
  }

  if (row.expires_at.getTime() <= now.getTime()) {
    await db.transaction(async (tx) => {
      await tx
        .update(passports)
        .set({ status: 'expired', ciphertext: null, iv: null, updated_at: now })
        .where(eq(passports.id, row.id));
      await tx.delete(passportMessages).where(eq(passportMessages.passport_id, row.id));
      await tx.insert(passportEvents).values({
        passport_id: row.id,
        service_id: row.routing,
        event: 'expired',
        at: now,
      });
    });
    return null;
  }

  const msgs = await db
    .select()
    .from(passportMessages)
    .where(eq(passportMessages.passport_id, row.id))
    .orderBy(asc(passportMessages.created_at));

  return {
    items: msgs.map(mapPassportMessageRow),
  };
}

export async function sendPassportMessageFromSurvivor(
  db: DbClient,
  input: PassportMessageSendRequest,
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<PassportMessageItem | null> {
  const row = await findAndAuthenticatePassport(db, {
    code: input.code,
    ...(input.revokeToken ? { revokeToken: input.revokeToken } : {}),
    ...(input.codeWord ? { codeWord: input.codeWord } : {}),
  });
  if (!row) {
    return null;
  }

  const currentStatus = row.status as PassportStatus;
  if (currentStatus === 'revoked' || currentStatus === 'expired' || currentStatus === 'closed') {
    return null;
  }

  if (row.expires_at.getTime() <= now.getTime()) {
    await db.transaction(async (tx) => {
      await tx
        .update(passports)
        .set({ status: 'expired', ciphertext: null, iv: null, updated_at: now })
        .where(eq(passports.id, row.id));
      await tx.delete(passportMessages).where(eq(passportMessages.passport_id, row.id));
      await tx.insert(passportEvents).values({
        passport_id: row.id,
        service_id: row.routing,
        event: 'expired',
        at: now,
      });
    });
    return null;
  }

  const inserted = await db
    .insert(passportMessages)
    .values({
      passport_id: row.id,
      sender: 'survivor',
      service_id: row.routing,
      ciphertext: input.ciphertext,
      iv: input.iv,
      created_at: now,
    })
    .returning();

  const created = inserted[0];
  if (!created) {
    throw new Error('Failed to store passport message');
  }

  streamBus?.publish('passport.updated', {
    serviceId: row.routing,
    status: currentStatus,
  });

  return mapPassportMessageRow(created);
}
