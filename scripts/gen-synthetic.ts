// OWNER: Jemmy & Sosena | TASK: A6 / D6 | STATUS: implemented (synthetic fixture preview)
import { SYNTHETIC_SERVICES_SEED } from '../backend/src/db/seed/index.js';

const summary = SYNTHETIC_SERVICES_SEED.map((svc) => ({
  id: svc.id,
  type: svc.type,
  region: svc.region,
  capacity_status: svc.capacity_status,
  synthetic: svc.synthetic,
}));

console.log(JSON.stringify({ synthetic: true, count: summary.length, services: summary }, null, 2));
