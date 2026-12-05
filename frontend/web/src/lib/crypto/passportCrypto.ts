function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes.at(i) ?? 0);
  }
  return btoa(binary);
}

function fromBase64Any(b64: string): Uint8Array {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes.set([bin.charCodeAt(i)], i);
  }
  return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

export interface EncryptedPassportPackage {
  ciphertext: string;
  iv: string;
  outOfBandKey: string;
}

export function extractOutOfBandKey(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Decryption key is required.');
  }

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as { key?: unknown; k?: unknown };
    if (typeof parsed.key === 'string' && parsed.key.trim()) return parsed.key.trim();
    if (typeof parsed.k === 'string' && parsed.k.trim()) return parsed.k.trim();
  }

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    const fragment = trimmed.slice(hashIdx + 1);
    if (fragment.includes('=')) {
      const params = new URLSearchParams(fragment);
      const keyParam = params.get('k') ?? params.get('key');
      if (keyParam) return keyParam.trim();
    }
    return fragment.trim();
  }

  return trimmed;
}

async function importAesGcmKey(keyB64Url: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const raw = fromBase64Any(extractOutOfBandKey(keyB64Url));
  if (raw.length !== 32) {
    throw new Error('Decryption key must be 256 bits (32 bytes).');
  }
  return crypto.subtle.importKey('raw', toArrayBuffer(raw), { name: 'AES-GCM' }, false, usages);
}

/**
 * Generates an ephemeral AES-256-GCM key in browser memory, encrypts the payload,
 * and returns standard base64 `{ ciphertext, iv }` plus `outOfBandKey` (base64url).
 * The decryption key MUST stay out-of-band (QR or URL `#` fragment) and NEVER hit the API.
 */
export async function encryptPassportForHandoff(
  payload: unknown,
): Promise<EncryptedPassportPackage> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iv: bytesToBase64(iv),
    outOfBandKey: toBase64Url(rawKey),
  };
}

export async function encryptWithOutOfBandKey(
  payload: unknown,
  keyB64Url: string,
): Promise<{ ciphertext: string; iv: string }> {
  const key = await importAesGcmKey(keyB64Url, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptWithOutOfBandKey(
  ciphertextB64: string,
  ivB64: string,
  keyB64Url: string,
): Promise<unknown> {
  const key = await importAesGcmKey(keyB64Url, ['decrypt']);
  const ivBytes = fromBase64Any(ivB64);
  if (ivBytes.length !== 12) {
    throw new Error('Invalid AES-GCM IV length.');
  }
  const cipherBytes = fromBase64Any(ciphertextB64);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(ivBytes) },
    key,
    toArrayBuffer(cipherBytes),
  );
  const text = new TextDecoder().decode(plainBuf);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
