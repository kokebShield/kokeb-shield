import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { createTestEnv } from '../../test/pgTestDb.js';

describe('receipts module (Ed25519)', () => {
  it('signs a SHA-256 hash and verifies the signature with the public key endpoint', async () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    const pkcs8Base64 = (privateKey.export({ type: 'pkcs8', format: 'der' }) as Buffer).toString(
      'base64',
    );
    const app = await buildApp(createTestEnv({ RECEIPT_PRIVATE_KEY: pkcs8Base64 }));

    try {
      const digest = 'a'.repeat(64);
      const signRes = await app.inject({
        method: 'POST',
        url: '/api/v1/receipts/sign',
        payload: {
          hash: digest,
          clientTimestamp: '2026-12-04T12:00:00.000Z',
        },
      });
      expect(signRes.statusCode).toBe(200);
      const signed = signRes.json();
      expect(signed.hash).toBe(digest);

      const keyRes = await app.inject({
        method: 'GET',
        url: '/api/v1/receipts/public-key',
      });
      expect(keyRes.statusCode).toBe(200);
      const keyBody = keyRes.json();
      expect(keyBody.algorithm).toBe('Ed25519');
      expect(keyBody.keyId).toBe(signed.keyId);

      const pubKey = createPublicKey(keyBody.publicKeyPem);
      const canonical = `${signed.hash}|${signed.signedAt}`;
      const isValid = verify(
        null,
        Buffer.from(canonical, 'utf8'),
        pubKey,
        Buffer.from(signed.signature, 'base64'),
      );
      expect(isValid).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('returns 503 when RECEIPT_PRIVATE_KEY is unconfigured and 400 for non-hex hashes', async () => {
    const app = await buildApp(createTestEnv({ RECEIPT_PRIVATE_KEY: '' }));
    try {
      const badRes = await app.inject({
        method: 'POST',
        url: '/api/v1/receipts/sign',
        payload: {
          hash: 'not-a-sha256',
          clientTimestamp: '2026-12-04T12:00:00.000Z',
        },
      });
      expect(badRes.statusCode).toBe(400);

      const unconfigured = await app.inject({
        method: 'POST',
        url: '/api/v1/receipts/sign',
        payload: {
          hash: 'b'.repeat(64),
          clientTimestamp: '2026-12-04T12:00:00.000Z',
        },
      });
      expect(unconfigured.statusCode).toBe(503);
      expect(unconfigured.json().error.code).toBe('SERVICE_UNAVAILABLE');
    } finally {
      await app.close();
    }
  });
});
