import type { AuditResponse } from '@safe-path/shared';
import { count, desc } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { auditLog } from '../../db/schema.js';

export interface WriteAuditEntryInput {
  actorStaffId: string | null;
  action: string;
  objectType: string;
  objectId: string;
  details?: Record<string, unknown>;
  reason?: string;
  at?: Date;
}

export async function writeAuditLog(db: DbClient, entry: WriteAuditEntryInput): Promise<void> {
  await db.insert(auditLog).values({
    actor_staff_id: entry.actorStaffId,
    action: entry.action,
    object_type: entry.objectType,
    object_id: entry.objectId,
    details: entry.details ?? null,
    reason: entry.reason ?? null,
    at: entry.at ?? new Date(),
  });
}

export async function listAuditLogs(
  db: DbClient,
  page: number,
  limit: number,
): Promise<AuditResponse> {
  const offset = (page - 1) * limit;
  const [rows, countRows] = await Promise.all([
    db.select().from(auditLog).orderBy(desc(auditLog.at)).limit(limit).offset(offset),
    db.select({ total: count() }).from(auditLog),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      actorStaffId: row.actor_staff_id,
      action: row.action,
      objectType: row.object_type,
      objectId: row.object_id,
      at: row.at.toISOString(),
    })),
    total: Number(countRows[0]?.total ?? 0),
    page,
    limit,
  };
}
