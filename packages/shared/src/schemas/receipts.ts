import { z } from 'zod';

export const ReceiptSignRequestSchema = z.object({
  hash: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{64}$/, 'hash must be a 64-character SHA-256 hex digest')
    .transform((v) => v.toLowerCase()),
  clientTimestamp: z.string().datetime(),
});
export type ReceiptSignRequest = z.infer<typeof ReceiptSignRequestSchema>;

export const ReceiptSignResponseSchema = z.object({
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  signedAt: z.string().datetime(),
  keyId: z.string().min(1).max(64),
  signature: z.string().min(1),
});
export type ReceiptSignResponse = z.infer<typeof ReceiptSignResponseSchema>;

export const ReceiptPublicKeyResponseSchema = z.object({
  keyId: z.string().min(1).max(64),
  algorithm: z.literal('Ed25519'),
  publicKeyPem: z.string().min(1),
});
export type ReceiptPublicKeyResponse = z.infer<typeof ReceiptPublicKeyResponseSchema>;
