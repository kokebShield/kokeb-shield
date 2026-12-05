import { z } from 'zod';
import { LanguageSchema, ServiceTypeSchema, StaffRoleSchema } from '../enums.js';
import { ServiceSchema } from './service.js';

export const StaffProfileSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().min(1).max(64),
  organizationId: z.string().uuid().nullable().optional(),
  role: StaffRoleSchema,
  email: z.string().email(),
  mfaVerified: z.boolean(),
  mustChangePassword: z.boolean().optional(),
});
export type StaffProfile = z.infer<typeof StaffProfileSchema>;

export const AuthChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z.string().min(8).max(128),
});
export type AuthChangePasswordRequest = z.infer<typeof AuthChangePasswordRequestSchema>;

export const AuthLoginRequestSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});
export type AuthLoginRequest = z.infer<typeof AuthLoginRequestSchema>;

export const AuthLoginResponseSchema = z.object({
  mfaRequired: z.boolean(),
  staff: StaffProfileSchema,
});
export type AuthLoginResponse = z.infer<typeof AuthLoginResponseSchema>;

export const AuthMfaRequestSchema = z.object({
  code: z.string().regex(/^\d{6}$/, '6-digit TOTP code required'),
});
export type AuthMfaRequest = z.infer<typeof AuthMfaRequestSchema>;

export const AuthMfaResponseSchema = z.object({
  authenticated: z.literal(true),
  staff: StaffProfileSchema,
});
export type AuthMfaResponse = z.infer<typeof AuthMfaResponseSchema>;

export const AuthLogoutResponseSchema = z.object({
  ok: z.literal(true),
});
export type AuthLogoutResponse = z.infer<typeof AuthLogoutResponseSchema>;

export const AuthMeResponseSchema = z.object({
  staff: StaffProfileSchema,
});
export type AuthMeResponse = z.infer<typeof AuthMeResponseSchema>;

export const SelfRegisterStaffRoleSchema = z.enum([
  'nurse',
  'shelter_coordinator',
  'legal_officer',
  'counsellor',
]);
export type SelfRegisterStaffRole = z.infer<typeof SelfRegisterStaffRoleSchema>;

export const AuthRegisterOrganizationRequestSchema = z.object({
  serviceId: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Lowercase letters, digits, and hyphens only'),
  organizationName: z.string().trim().min(2).max(120),
  serviceType: ServiceTypeSchema,
  region: z.string().trim().min(2).max(64),
  zone: z.string().trim().min(2).max(64).default('City / Zone'),
  woreda: z.string().trim().min(1).max(64).default('Woreda 01'),
  phonePublic: z.string().trim().min(3).max(40),
  hours: z.string().trim().min(2).max(80).default('24/7'),
  languages: z.array(LanguageSchema).min(1).max(4).default(['en', 'am']),
  femaleStaff: z.boolean().default(true),
  role: SelfRegisterStaffRoleSchema,
  email: z.string().trim().email().max(160),
  password: z.string().min(10).max(128),
});
export type AuthRegisterOrganizationRequest = z.infer<typeof AuthRegisterOrganizationRequestSchema>;

export const AuthRegisterOrganizationResponseSchema = z.object({
  service: ServiceSchema,
  staff: StaffProfileSchema,
  mfaRequired: z.boolean(),
  totpSecret: z.string().optional(),
  otpauthUri: z.string().optional(),
});
export type AuthRegisterOrganizationResponse = z.infer<
  typeof AuthRegisterOrganizationResponseSchema
>;
