import { K_ANON_MIN, type GapsResponse, type ServiceType } from '@safe-path/shared';
import { count, eq } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { passports, services } from '../../db/schema.js';
import { applyKAnonymity } from '../../lib/kAnon.js';

export async function getStaffGaps(
  db: DbClient,
  regionFilter?: string,
  now: Date = new Date(),
): Promise<GapsResponse> {
  const query = db
    .select({
      region: services.region,
      serviceType: services.type,
      count: count(passports.id),
    })
    .from(passports)
    .innerJoin(services, eq(passports.routing, services.id))
    .where(regionFilter ? eq(services.region, regionFilter) : undefined)
    .groupBy(services.region, services.type);

  const rows = await query;

  const cells = applyKAnonymity(
    rows.map((r) => ({
      region: r.region,
      serviceType: r.serviceType as ServiceType,
      count: Number(r.count),
    })),
    K_ANON_MIN,
  );

  return {
    kMin: K_ANON_MIN,
    cells,
    generatedAt: now.toISOString(),
  };
}
