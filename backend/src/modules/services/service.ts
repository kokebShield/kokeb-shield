import type {
  Language,
  Service,
  ServiceListQuery,
  ServiceListResponse,
  ServiceType,
  CapacityStatus,
} from '@safe-path/shared';
import { and, asc, count, eq, sql, type SQL } from 'drizzle-orm';
import type { DbClient } from '../../db/client.js';
import { services } from '../../db/schema.js';

type ServiceRow = typeof services.$inferSelect;

function mapRowToService(row: ServiceRow): Service {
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

export async function listServices(
  db: DbClient,
  query: ServiceListQuery,
): Promise<ServiceListResponse> {
  const conditions: SQL[] = [];

  if (query.type) {
    conditions.push(eq(services.type, query.type));
  }
  if (query.region) {
    conditions.push(eq(services.region, query.region));
  }
  if (query.capacity_status) {
    conditions.push(eq(services.capacity_status, query.capacity_status));
  }
  if (query.language) {
    const langJson = JSON.stringify([query.language]);
    conditions.push(sql`${services.languages} @> ${langJson}::jsonb`);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.limit;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(services)
      .where(whereClause)
      .orderBy(asc(services.id))
      .limit(query.limit)
      .offset(offset),
    db.select({ total: count() }).from(services).where(whereClause),
  ]);

  const items = rows.map(mapRowToService);
  const total = Number(countRows[0]?.total ?? 0);

  return {
    items,
    total,
    page: query.page,
    limit: query.limit,
    synthetic: items.length === 0 ? true : items.some((item) => item.synthetic),
  };
}

export async function getServiceById(db: DbClient, id: string): Promise<Service | null> {
  const rows = await db.select().from(services).where(eq(services.id, id)).limit(1);
  const row = rows[0];
  return row ? mapRowToService(row) : null;
}
