import { MAX_LOG_RETENTION_DAYS } from '@safe-path/shared';
import { and, inArray, lte } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import {
  auditLog,
  passportEvents,
  passportMessages,
  passports,
  sessions,
} from '../../db/schema.js';

const NON_TERMINAL_STATUSES = ['issued', 'redeemed', 'accepted', 'referred'] as const;

export async function expireStalePassports(db: DbClient, now: Date = new Date()): Promise<number> {
  return db.transaction(async (tx) => {
    const expiredRows = await tx
      .update(passports)
      .set({
        status: 'expired',
        ciphertext: null,
        iv: null,
        updated_at: now,
      })
      .where(
        and(inArray(passports.status, [...NON_TERMINAL_STATUSES]), lte(passports.expires_at, now)),
      )
      .returning({
        id: passports.id,
        routing: passports.routing,
      });

    if (expiredRows.length > 0) {
      const expiredIds = expiredRows.map((row) => row.id);
      await tx.delete(passportMessages).where(inArray(passportMessages.passport_id, expiredIds));
      await tx.insert(passportEvents).values(
        expiredRows.map((row) => ({
          passport_id: row.id,
          service_id: row.routing,
          event: 'expired',
          at: now,
        })),
      );
    }

    return expiredRows.length;
  });
}

export async function purgeExpiredOperationalData(
  db: DbClient,
  now: Date = new Date(),
): Promise<{ auditDeleted: number; eventsDeleted: number; sessionsDeleted: number }> {
  const retentionCutoff = new Date(now.getTime() - MAX_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);

  return db.transaction(async (tx) => {
    const [deletedAudit, deletedEvents, deletedSessions] = await Promise.all([
      tx.delete(auditLog).where(lte(auditLog.at, retentionCutoff)).returning({ id: auditLog.id }),
      tx
        .delete(passportEvents)
        .where(lte(passportEvents.at, retentionCutoff))
        .returning({ id: passportEvents.id }),
      tx
        .delete(sessions)
        .where(lte(sessions.expires_at, now))
        .returning({ token_hash: sessions.token_hash }),
    ]);

    return {
      auditDeleted: deletedAudit.length,
      eventsDeleted: deletedEvents.length,
      sessionsDeleted: deletedSessions.length,
    };
  });
}

export function startPassportExpiryWorker(db: DbClient, intervalMs = 60_000): { stop: () => void } {
  const timer = setInterval(() => {
    void expireStalePassports(db)
      .then(() => purgeExpiredOperationalData(db))
      .catch(() => {
        // Errors are swallowed in background tick; never log payloads.
      });
  }, intervalMs);

  timer.unref();

  return {
    stop: () => clearInterval(timer),
  };
}
