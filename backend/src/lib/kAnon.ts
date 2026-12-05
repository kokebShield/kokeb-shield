import { K_ANON_MIN, type GapCell, type ServiceType } from '@safe-path/shared';

export interface RawGapCount {
  region: string;
  serviceType: ServiceType;
  count: number;
}

export function applyKAnonymity(rows: readonly RawGapCount[], kMin = K_ANON_MIN): GapCell[] {
  return rows.map((row) => {
    const suppressed = row.count < kMin;
    return {
      region: row.region,
      serviceType: row.serviceType,
      count: suppressed ? null : row.count,
      suppressed,
    };
  });
}
