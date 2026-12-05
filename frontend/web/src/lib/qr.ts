// OWNER: Elsa & Sosi | TASK: B6 / C3
// QR payloads carry only approved references or out-of-band client decryption keys.
export type SafePathQrPayload = { version: 1; kind: 'synthetic-reference'; reference: string };
export type PassportKeyQrPayload = {
  version: 1;
  kind: 'passport-key';
  code: string;
  serviceId: string;
  key: string;
};

export function createQrPayload(reference: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(reference)) throw new Error('Invalid QR reference');
  return JSON.stringify({
    version: 1,
    kind: 'synthetic-reference',
    reference,
  } satisfies SafePathQrPayload);
}

export function createPassportKeyQrPayload(
  code: string,
  serviceId: string,
  outOfBandKey: string,
): string {
  return JSON.stringify({
    version: 1,
    kind: 'passport-key',
    code,
    serviceId,
    key: outOfBandKey,
  } satisfies PassportKeyQrPayload);
}

export function buildOutOfBandShareFragment(code: string, outOfBandKey: string): string {
  return `#k=${encodeURIComponent(outOfBandKey)}&c=${encodeURIComponent(code)}`;
}

export function parseQrPayload(raw: string): SafePathQrPayload | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const candidate = value as Record<string, unknown>;
    if (
      candidate.version !== 1 ||
      candidate.kind !== 'synthetic-reference' ||
      typeof candidate.reference !== 'string'
    )
      return null;
    return /^[A-Za-z0-9_-]{1,64}$/.test(candidate.reference)
      ? { version: 1, kind: 'synthetic-reference', reference: candidate.reference }
      : null;
  } catch {
    return null;
  }
}
