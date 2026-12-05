import { createPrivateKey, createPublicKey, sign, type KeyObject } from 'node:crypto';
import type { ReceiptPublicKeyResponse, ReceiptSignResponse } from '@safe-path/shared';
import { sha256Hex } from '../../lib/crypto.js';

export class ReceiptKeyUnavailableError extends Error {
  constructor() {
    super('Receipt signing key not configured');
    this.name = 'ReceiptKeyUnavailableError';
  }
}

function loadSigningKeys(privateKeyBase64: string): {
  privateKey: KeyObject;
  publicKeyPem: string;
  keyId: string;
} {
  if (!privateKeyBase64.trim()) {
    throw new ReceiptKeyUnavailableError();
  }

  const privateKey = createPrivateKey({
    key: Buffer.from(privateKeyBase64, 'base64'),
    format: 'der',
    type: 'pkcs8',
  });
  const publicKey = createPublicKey(privateKey);
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const keyId = `ed25519-${sha256Hex(publicKeyPem).slice(0, 12)}`;

  return { privateKey, publicKeyPem, keyId };
}

export function signEvidenceHash(
  hash: string,
  privateKeyBase64: string,
  now: Date = new Date(),
): ReceiptSignResponse {
  const { privateKey, keyId } = loadSigningKeys(privateKeyBase64);
  const normalizedHash = hash.toLowerCase();
  const signedAt = now.toISOString();
  const canonicalPayload = `${normalizedHash}|${signedAt}`;
  const signature = sign(null, Buffer.from(canonicalPayload, 'utf8'), privateKey).toString(
    'base64',
  );

  return {
    hash: normalizedHash,
    signedAt,
    keyId,
    signature,
  };
}

export function getReceiptPublicKey(privateKeyBase64: string): ReceiptPublicKeyResponse {
  const { publicKeyPem, keyId } = loadSigningKeys(privateKeyBase64);
  return {
    keyId,
    algorithm: 'Ed25519',
    publicKeyPem,
  };
}
