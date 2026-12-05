// Privacy-first dual-PIN hashing and verification using Web Crypto API (PBKDF2-SHA256)

export const PBKDF2_ITERATIONS = 150_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;
const STORE_KEY = 'cycle_pin_store_v1';

export type HashedPinRecord = {
  salt: string;
  hash: string;
  iterations: number;
  length: number;
};

export type DualPinStore = {
  safe: HashedPinRecord;
  duress: HashedPinRecord;
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function validatePinFormat(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) {
    return 'Enter 4 to 6 digits.';
  }
  // Reject all identical digits (e.g., 1111, 00000)
  if (/^(\d)\1+$/.test(pin)) {
    return 'Avoid repeated digits like 1111 or 0000.';
  }
  // Reject ascending or descending sequences (e.g., 1234, 4321, 23456)
  let ascending = true;
  let descending = true;
  for (let i = 1; i < pin.length; i += 1) {
    const prev = pin.charCodeAt(i - 1);
    const curr = pin.charCodeAt(i);
    if (curr !== prev + 1) ascending = false;
    if (curr !== prev - 1) descending = false;
  }
  if (ascending || descending) {
    return 'Avoid simple sequences like 1234 or 4321.';
  }
  return null;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function derivePbkdf2Bits(
  pin: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const subtle = globalThis.crypto.subtle;
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as BufferSource,
      iterations,
    },
    keyMaterial,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

export async function hashPin(pin: string, providedSalt?: Uint8Array): Promise<HashedPinRecord> {
  const salt = providedSalt ?? globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await derivePbkdf2Bits(pin, salt, PBKDF2_ITERATIONS);
  return {
    salt: toHex(salt),
    hash: toHex(derived),
    iterations: PBKDF2_ITERATIONS,
    length: pin.length,
  };
}

export async function verifyPin(pin: string, record: HashedPinRecord): Promise<boolean> {
  const salt = fromHex(record.salt);
  const expected = fromHex(record.hash);
  const actual = await derivePbkdf2Bits(pin, salt, record.iterations);
  return constantTimeEqual(actual, expected);
}

/**
 * Always evaluates BOTH safe and duress hashes in parallel, and normalizes
 * total execution time to reduce timing side-channels.
 */
export async function verifyDualPin(
  safeCandidate: string,
  duressCandidate: string,
  store: DualPinStore,
  minElapsedMs = 45,
): Promise<'safe' | 'duress' | null> {
  const started = Date.now();
  const [safeMatched, duressMatched] = await Promise.all([
    verifyPin(safeCandidate, store.safe),
    verifyPin(duressCandidate, store.duress),
  ]);
  const elapsed = Date.now() - started;
  if (elapsed < minElapsedMs) {
    await new Promise((resolve) => setTimeout(resolve, minElapsedMs - elapsed));
  }
  if (safeMatched) return 'safe';
  if (duressMatched) return 'duress';
  return null;
}

export function loadDualPinStore(): DualPinStore | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DualPinStore>;
    if (parsed?.safe?.salt && parsed?.safe?.hash && parsed?.duress?.salt && parsed?.duress?.hash) {
      return parsed as DualPinStore;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveDualPinStore(store: DualPinStore): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    // Ensure no plaintext PIN remains in legacy keys
    localStorage.removeItem('calc_plus_pin');
  } catch {
    // Ignore storage write errors
  }
}

export function clearDualPinStore(): void {
  try {
    localStorage.removeItem(STORE_KEY);
    localStorage.removeItem('calc_plus_pin');
    localStorage.removeItem('cycle_configured');
  } catch {
    // Ignore storage clear errors
  }
}
