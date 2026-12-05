import type { ConsentScope, PassportCreateResponse } from '@safe-path/shared';

const STORAGE_KEY = 'kokeb_demo_passports_v1';

export interface DemoPassportRecord {
  api: PassportCreateResponse;
  ciphertext: string;
  iv: string;
  scopes: ConsentScope[];
  routing: string;
  createdAt: string;
}

function readRecords(): DemoPassportRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DemoPassportRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveDemoPassport(record: DemoPassportRecord): void {
  try {
    const next = [record, ...readRecords().filter((item) => item.api.code !== record.api.code)].slice(0, 10);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Demo fallback remains usable even when browser storage is unavailable.
  }
}
