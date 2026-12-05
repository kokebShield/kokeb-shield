function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes.at(i) ?? 0);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes.set([bin.charCodeAt(i)], i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

/**
 * Extracts the base64url AES-256 key whether staff paste a raw key, a `CODE#<key>` handoff string,
 * a URL with `#k=...`, or a survivor QR JSON string `{ version: 1, kind: 'passport-key', key: '...' }`.
 */
export function extractOutOfBandKey(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Paste the out-of-band decryption key from the survivor QR or handoff link.');
  }

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as { key?: unknown; k?: unknown };
    if (typeof parsed.key === 'string' && parsed.key.trim()) {
      return parsed.key.trim();
    }
    if (typeof parsed.k === 'string' && parsed.k.trim()) {
      return parsed.k.trim();
    }
  }

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    const fragment = trimmed.slice(hashIdx + 1);
    if (fragment.includes('=')) {
      const params = new URLSearchParams(fragment);
      const keyParam = params.get('k') ?? params.get('key');
      if (keyParam) {
        return keyParam.trim();
      }
    }
    return fragment.trim();
  }

  return trimmed;
}

async function importKey(rawKeyInput: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const keyB64 = extractOutOfBandKey(rawKeyInput);
  const keyBytes = fromBase64(keyB64);
  if (keyBytes.length !== 32) {
    throw new Error('Decryption key must be a 256-bit (32-byte) AES-GCM key.');
  }
  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'AES-GCM' },
    false,
    usages,
  );
}

export async function decryptPassportPayload(
  ciphertextB64: string,
  ivB64: string,
  rawKeyInput: string,
): Promise<unknown> {
  const cryptoKey = await importKey(rawKeyInput, ['decrypt']);
  const ivBytes = fromBase64(ivB64);
  if (ivBytes.length !== 12) {
    throw new Error('Invalid passport IV length.');
  }

  const cipherBytes = fromBase64(ciphertextB64);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(ivBytes) },
    cryptoKey,
    toArrayBuffer(cipherBytes),
  );
  const text = new TextDecoder().decode(plainBuf);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export async function encryptReplyWithOutOfBandKey(
  payload: unknown,
  rawKeyInput: string,
): Promise<{ ciphertext: string; iv: string }> {
  const cryptoKey = await importKey(rawKeyInput, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, plainBytes);
  return {
    ciphertext: toBase64(new Uint8Array(encryptedBuf)),
    iv: toBase64(iv),
  };
}
