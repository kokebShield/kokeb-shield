import type { ConsentScope, PassportCreateResponse, StaffPassportRedeemResponse } from '@safe-path/shared';

const STORAGE_KEY = 'kokeb_demo_passports_v1';

interface DemoPassportRecord {
  api: PassportCreateResponse;
  ciphertext: string;
  iv: string;
  scopes: ConsentScope[];
  routing: string;
  createdAt: string;
}

export function redeemDemoPassport(code: string): StaffPassportRedeemResponse | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const records = raw ? (JSON.parse(raw) as DemoPassportRecord[]) : [];
    const record = records.find((item) => item.api.code.toUpperCase() === code.toUpperCase());
    if (!record) return null;
    return {
      id: record.api.id,
      status: 'redeemed',
      ciphertext: record.ciphertext,
      iv: record.iv,
      scopes: record.scopes,
      routing: record.routing,
      createdAt: record.createdAt,
      expiresAt: record.api.expiresAt,
    };
  } catch {
    return null;
  }
}
