import type {
  AlertCreateRequest,
  AlertCreateResponse,
  AlertKind,
  AlertStatus,
  AlertStatusUpdateResponse,
  StaffAlertsQuery,
  StaffAlertsResponse,
} from '@safe-path/shared';
import { desc, eq } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { alerts } from '../../db/schema.js';
import type { StaffStreamBus } from '../../lib/streamBus.js';
import type { AuthenticatedStaff } from '../../plugins/auth.js';
import { writeAuditLog } from '../audit/service.js';

/**
 * SIMULATED alert workflow — stores coarse region & kind only (no personal data),
 * notifies opted-in responder/admin SSE streams, and NEVER dispatches police or external agencies.
 */
export async function createSimulatedAlert(
  db: DbClient,
  input: AlertCreateRequest,
  streamBus?: StaffStreamBus,
  now: Date = new Date(),
): Promise<AlertCreateResponse> {
  const rows = await db
    .insert(alerts)
    .values({
      kind: input.kind,
      region_coarse: input.regionCoarse,
      status: 'open',
      created_at: now,
    })
    .returning();

  const row = rows[0];
  if (!row) {
    throw new Error('Failed to create alert');
  }

  streamBus?.publish('alert.created', {
    kind: row.kind as AlertKind,
    regionCoarse: row.region_coarse,
  });

  return {
    id: row.id,
    kind: row.kind as AlertKind,
    regionCoarse: row.region_coarse,
    status: row.status as AlertStatus,
    simulated: true,
    notice: 'SIMULATED ALERT: Visible to opted-in demo responders only. No automatic dispatch.',
    createdAt: row.created_at.toISOString(),
  };
}

export class AlertNotFoundError extends Error {
  constructor() {
    super('Alert not found');
    this.name = 'AlertNotFoundError';
  }
}

export async function listAlerts(
  db: DbClient,
  query: StaffAlertsQuery,
): Promise<StaffAlertsResponse> {
  const rows = query.status
    ? await db
        .select()
        .from(alerts)
        .where(eq(alerts.status, query.status))
        .orderBy(desc(alerts.created_at))
        .limit(query.limit)
    : await db.select().from(alerts).orderBy(desc(alerts.created_at)).limit(query.limit);

  return {
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind as AlertKind,
      regionCoarse: row.region_coarse,
      status: row.status as AlertStatus,
      createdAt: row.created_at.toISOString(),
    })),
  };
}

export async function updateAlertStatus(
  db: DbClient,
  staff: AuthenticatedStaff,
  alertId: string,
  status: 'acknowledged' | 'resolved',
  now: Date = new Date(),
): Promise<AlertStatusUpdateResponse> {
  const updated = await db.update(alerts).set({ status }).where(eq(alerts.id, alertId)).returning();

  const row = updated[0];
  if (!row) {
    throw new AlertNotFoundError();
  }

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: `alert.${status}`,
    objectType: 'alert',
    objectId: row.id,
    at: now,
  });

  return {
    id: row.id,
    kind: row.kind as AlertKind,
    regionCoarse: row.region_coarse,
    status: row.status as AlertStatus,
    createdAt: row.created_at.toISOString(),
  };
}
