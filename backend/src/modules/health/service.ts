import type { HealthResponse } from './schema.js';

export function getHealthStatus(): HealthResponse {
  return { status: 'ok' };
}
