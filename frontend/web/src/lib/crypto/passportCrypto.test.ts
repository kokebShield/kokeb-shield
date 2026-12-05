import { describe, expect, it } from 'vitest';
import {
  decryptPassportPayload,
  encryptReplyWithOutOfBandKey,
} from '../../../../portal/src/lib/decryptPassport.js';
import { buildOutOfBandShareFragment, createPassportKeyQrPayload } from '../qr.js';
import {
  decryptWithOutOfBandKey,
  encryptPassportForHandoff,
  encryptWithOutOfBandKey,
} from './passportCrypto.js';

describe('end-to-end passport WebCrypto handoff & two-way chat', () => {
  it('encrypts in survivor web, decrypts in portal via QR/#k/CODE#KEY, and supports encrypted two-way replies', async () => {
    const sample = {
      scopes: ['triage_summary'],
      timingWindow: 'within72',
      summary: 'Need safe referral to health clinic',
    };
    const encrypted = await encryptPassportForHandoff(sample);

    expect(encrypted.outOfBandKey.length).toBeGreaterThanOrEqual(43);
    expect(Buffer.from(encrypted.iv, 'base64').length).toBe(12);

    const qrJson = createPassportKeyQrPayload('2A3B4C', 'gandhi-osc', encrypted.outOfBandKey);
    const decodedFromQr = await decryptPassportPayload(encrypted.ciphertext, encrypted.iv, qrJson);
    expect(decodedFromQr).toEqual(sample);

    const fragment = buildOutOfBandShareFragment('2A3B4C', encrypted.outOfBandKey);
    const decodedFromFragment = await decryptPassportPayload(
      encrypted.ciphertext,
      encrypted.iv,
      `https://portal.example/${fragment}`,
    );
    expect(decodedFromFragment).toEqual(sample);

    // Combined CODE#KEY handoff
    const combinedHandoff = `2A3B4C#${encrypted.outOfBandKey}`;
    const decodedFromCombined = await decryptPassportPayload(
      encrypted.ciphertext,
      encrypted.iv,
      combinedHandoff,
    );
    expect(decodedFromCombined).toEqual(sample);

    // Survivor -> Organization encrypted follow-up -> Portal decrypts -> Portal replies -> Survivor decrypts
    const survivorMsg = await encryptWithOutOfBandKey(
      { text: 'I am near gate 2', sentAt: '2026-12-04T12:00:00Z' },
      encrypted.outOfBandKey,
    );
    const portalReadsMsg = await decryptPassportPayload(
      survivorMsg.ciphertext,
      survivorMsg.iv,
      combinedHandoff,
    );
    expect((portalReadsMsg as { text: string }).text).toBe('I am near gate 2');

    const orgReply = await encryptReplyWithOutOfBandKey(
      { text: 'Nurse Selam is waiting at Room 4', sentAt: '2026-12-04T12:01:00Z' },
      combinedHandoff,
    );
    const survivorReadsReply = await decryptWithOutOfBandKey(
      orgReply.ciphertext,
      orgReply.iv,
      encrypted.outOfBandKey,
    );
    expect((survivorReadsReply as { text: string }).text).toBe('Nurse Selam is waiting at Room 4');
  });
});
