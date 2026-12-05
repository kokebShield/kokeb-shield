import type { CapacityStatus, CapacityUpdateResponse } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { services } from '../../db/schema.js';
import type { AuthenticatedStaff } from '../../plugins/auth.js';
import { writeAuditLog } from '../audit/service.js';

export async function updateOwnServiceCapacity(
  db: DbClient,
  staff: AuthenticatedStaff,
  capacityStatus: CapacityStatus,
  now: Date = new Date(),
): Promise<CapacityUpdateResponse | null> {
  const updated = await db
    .update(services)
    .set({
      capacity_status: capacityStatus,
      updated_at: now,
    })
    .where(eq(services.id, staff.serviceId))
    .returning({
      id: services.id,
      capacity_status: services.capacity_status,
      updated_at: services.updated_at,
    });

  const row = updated[0];
  if (!row) {
    return null;
  }

  await writeAuditLog(db, {
    actorStaffId: staff.id,
    action: `service.capacity.${capacityStatus}`,
    objectType: 'service',
    objectId: row.id,
    at: now,
  });

  return {
    id: row.id,
    capacity_status: row.capacity_status as CapacityStatus,
    updatedAt: row.updated_at.toISOString(),
  };
}
