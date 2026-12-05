import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  hashPin,
  PBKDF2_ITERATIONS,
  validatePinFormat,
  verifyDualPin,
  verifyPin,
} from './pinCrypto.js';

describe('pinCrypto', () => {
  it('validates 4-6 digit PINs and rejects sequences or repeats', () => {
    expect(validatePinFormat('123')).toBeTruthy();
    expect(validatePinFormat('1234')).toMatch(/sequence/i);
    expect(validatePinFormat('54321')).toMatch(/sequence/i);
    expect(validatePinFormat('1111')).toMatch(/repeated/i);
    expect(validatePinFormat('000000')).toMatch(/repeated/i);
    expect(validatePinFormat('2580')).toBeNull();
    expect(validatePinFormat('73915')).toBeNull();
  });

  it('compares byte arrays in constant time', () => {
    const a = new Uint8Array([1, 2, 3, 4]);
    const b = new Uint8Array([1, 2, 3, 4]);
    const c = new Uint8Array([1, 2, 3, 5]);
    const d = new Uint8Array([1, 2, 3]);
    expect(constantTimeEqual(a, b)).toBe(true);
    expect(constantTimeEqual(a, c)).toBe(false);
    expect(constantTimeEqual(a, d)).toBe(false);
  });

  it('hashes with PBKDF2 (150k+ iterations) and verifies safe vs duress PINs', async () => {
    const safeRec = await hashPin('2580');
    const duressRec = await hashPin('7391');

    expect(safeRec.iterations).toBeGreaterThanOrEqual(150_000);
    expect(PBKDF2_ITERATIONS).toBe(150_000);
    expect(safeRec.salt).toHaveLength(32); // 16 random bytes in hex
    expect(safeRec.hash).not.toContain('2580');
    expect(duressRec.hash).not.toContain('7391');

    expect(await verifyPin('2580', safeRec)).toBe(true);
    expect(await verifyPin('9999', safeRec)).toBe(false);

    const store = { safe: safeRec, duress: duressRec };
    expect(await verifyDualPin('2580', '2580', store, 0)).toBe('safe');
    expect(await verifyDualPin('7391', '7391', store, 0)).toBe('duress');
    expect(await verifyDualPin('0482', '0482', store, 0)).toBeNull();
  });
});
