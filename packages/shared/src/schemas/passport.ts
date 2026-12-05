import { z } from 'zod';
import {
  PASSPORT_CODE_LENGTH,
  PASSPORT_IV_LENGTH_BYTES,
  PASSPORT_MAX_CIPHERTEXT_BYTES,
  PASSPORT_MAX_CIPHERTEXT_CHARS,
  PASSPORT_REVOKE_TOKEN_MIN_LENGTH,
} from '../constants.js';
import { ConsentScopeSchema, PassportStatusSchema } from '../enums.js';

const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

function decodedBase64ByteLength(value: string): number {
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return (value.length * 3) / 4 - padding;
}

export const Base64CiphertextSchema = z
  .string()
  .min(4)
  .max(PASSPORT_MAX_CIPHERTEXT_CHARS)
  .refine(
    (val) => val.length % 4 === 0 && BASE64_REGEX.test(val),
    'Ciphertext must be valid base64',
  )
  .refine(
    (val) => decodedBase64ByteLength(val) <= PASSPORT_MAX_CIPHERTEXT_BYTES,
    `Ciphertext exceeds maximum size of ${PASSPORT_MAX_CIPHERTEXT_BYTES} bytes`,
  );

export const Base64IvSchema = z
  .string()
  .min(16)
  .max(24)
  .refine((val) => val.length % 4 === 0 && BASE64_REGEX.test(val), 'IV must be valid base64')
  .refine(
    (val) => decodedBase64ByteLength(val) === PASSPORT_IV_LENGTH_BYTES,
    `IV must decode to ${PASSPORT_IV_LENGTH_BYTES} bytes (96-bit AES-GCM IV)`,
  );

export const PassportCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(PASSPORT_CODE_LENGTH, `Passport code must be ${PASSPORT_CODE_LENGTH} characters`);

/**
 * Out-of-band key contract:
 * The browser encrypts survivor-selected payload client-side with AES-GCM-256 and
 * sends ONLY { ciphertext, iv, scopes, routing, codeWord?, consent } to the server.
 * The decryption key NEVER reaches the server; the client conveys it to the target
 * institution out of band (e.g., inside a QR payload or URL `#` fragment, which browsers
 * do not send to servers).
 */
export const PassportCreateRequestSchema = z.object({
  ciphertext: Base64CiphertextSchema,
  iv: Base64IvSchema,
  scopes: z.array(ConsentScopeSchema).min(1, 'At least one consent scope is required'),
  routing: z.string().min(1).max(64),
  codeWord: z.string().trim().min(3).max(64).optional(),
  consent: z.literal(true),
});
export type PassportCreateRequest = z.infer<typeof PassportCreateRequestSchema>;

export const PassportCreateResponseSchema = z.object({
  id: z.string().uuid(),
  code: PassportCodeSchema,
  expiresAt: z.string().datetime(),
  revokeToken: z.string().min(PASSPORT_REVOKE_TOKEN_MIN_LENGTH),
});
export type PassportCreateResponse = z.infer<typeof PassportCreateResponseSchema>;

export const PassportStatusRequestSchema = z
  .object({
    code: PassportCodeSchema,
    revokeToken: z.string().min(PASSPORT_REVOKE_TOKEN_MIN_LENGTH).max(256).optional(),
    codeWord: z.string().trim().min(3).max(64).optional(),
  })
  .refine((val) => Boolean(val.revokeToken || val.codeWord), {
    message: 'Either revokeToken or codeWord is required',
  });
export type PassportStatusRequest = z.infer<typeof PassportStatusRequestSchema>;

export const PassportStatusResponseSchema = z.object({
  status: PassportStatusSchema,
  expiresAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type PassportStatusResponse = z.infer<typeof PassportStatusResponseSchema>;

export const PassportIdParamsSchema = z.object({
  id: z.string().uuid(),
});
export type PassportIdParams = z.infer<typeof PassportIdParamsSchema>;

export const PassportRevokeRequestSchema = z.object({
  revokeToken: z.string().min(PASSPORT_REVOKE_TOKEN_MIN_LENGTH).max(256),
});
export type PassportRevokeRequest = z.infer<typeof PassportRevokeRequestSchema>;

export const PassportRevokeResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.literal('revoked'),
  revokedAt: z.string().datetime(),
});
export type PassportRevokeResponse = z.infer<typeof PassportRevokeResponseSchema>;

export const StaffPassportRedeemRequestSchema = z.object({
  code: PassportCodeSchema,
});
export type StaffPassportRedeemRequest = z.infer<typeof StaffPassportRedeemRequestSchema>;

export const StaffPassportRedeemResponseSchema = z.object({
  id: z.string().uuid(),
  status: PassportStatusSchema,
  ciphertext: z.string(),
  iv: z.string(),
  scopes: z.array(ConsentScopeSchema),
  routing: z.string().min(1).max(64),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});
export type StaffPassportRedeemResponse = z.infer<typeof StaffPassportRedeemResponseSchema>;

export const StaffIntakeItemSchema = z.object({
  id: z.string().uuid(),
  status: PassportStatusSchema,
  scopes: z.array(ConsentScopeSchema),
  routing: z.string().min(1).max(64),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});
export type StaffIntakeItem = z.infer<typeof StaffIntakeItemSchema>;

export const StaffIntakeQuerySchema = z.object({
  status: PassportStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type StaffIntakeQuery = z.infer<typeof StaffIntakeQuerySchema>;

export const StaffIntakeResponseSchema = z.object({
  items: z.array(StaffIntakeItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
});
export type StaffIntakeResponse = z.infer<typeof StaffIntakeResponseSchema>;

export const StaffPassportStatusUpdateRequestSchema = z.object({
  status: PassportStatusSchema,
});
export type StaffPassportStatusUpdateRequest = z.infer<
  typeof StaffPassportStatusUpdateRequestSchema
>;

export const StaffPassportStatusUpdateResponseSchema = z.object({
  id: z.string().uuid(),
  status: PassportStatusSchema,
  updatedAt: z.string().datetime(),
});
export type StaffPassportStatusUpdateResponse = z.infer<
  typeof StaffPassportStatusUpdateResponseSchema
>;

export const PassportMessageSenderSchema = z.enum(['survivor', 'organization']);
export type PassportMessageSender = z.infer<typeof PassportMessageSenderSchema>;

export const PassportMessageItemSchema = z.object({
  id: z.string().uuid(),
  passportId: z.string().uuid(),
  sender: PassportMessageSenderSchema,
  serviceId: z.string().min(1).max(64),
  ciphertext: z.string(),
  iv: z.string(),
  createdAt: z.string().datetime(),
});
export type PassportMessageItem = z.infer<typeof PassportMessageItemSchema>;

export const PassportMessageListRequestSchema = PassportStatusRequestSchema;
export type PassportMessageListRequest = z.infer<typeof PassportMessageListRequestSchema>;

export const PassportMessageListResponseSchema = z.object({
  items: z.array(PassportMessageItemSchema),
});
export type PassportMessageListResponse = z.infer<typeof PassportMessageListResponseSchema>;

export const PassportMessageSendRequestSchema = z
  .object({
    code: PassportCodeSchema,
    revokeToken: z.string().min(PASSPORT_REVOKE_TOKEN_MIN_LENGTH).max(256).optional(),
    codeWord: z.string().trim().min(3).max(64).optional(),
    ciphertext: Base64CiphertextSchema,
    iv: Base64IvSchema,
  })
  .refine((val) => Boolean(val.revokeToken || val.codeWord), {
    message: 'Either revokeToken or codeWord is required',
  });
export type PassportMessageSendRequest = z.infer<typeof PassportMessageSendRequestSchema>;

export const StaffPassportMessageCreateRequestSchema = z.object({
  ciphertext: Base64CiphertextSchema,
  iv: Base64IvSchema,
});
export type StaffPassportMessageCreateRequest = z.infer<
  typeof StaffPassportMessageCreateRequestSchema
>;
