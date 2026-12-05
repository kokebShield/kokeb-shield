import { z } from 'zod';

export const OrganizationStatusSchema = z.enum(['active', 'suspended']);
export type OrganizationStatus = z.infer<typeof OrganizationStatusSchema>;

export const LicenceStatusSchema = z.enum([
  'none',
  'pending_payment',
  'active',
  'expired',
  'suspended',
]);
export type LicenceStatus = z.infer<typeof LicenceStatusSchema>;

export const PaymentMethodSchema = z.enum(['telebirr', 'bank_transfer', 'gateway']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const PaymentStatusSchema = z.enum([
  'pending',
  'pending_verification',
  'paid',
  'failed',
  'rejected',
  'refunded',
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const FeatureSchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  description: z.string(),
});
export type FeatureItem = z.infer<typeof FeatureSchema>;

export const PlanSchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  yearlyPriceEtb: z.number().int().nonnegative(),
  active: z.boolean(),
  featureKeys: z.array(z.string()),
});
export type PlanItem = z.infer<typeof PlanSchema>;

export const UpsertPlanRequestSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9_]+$/),
  name: z.string().trim().min(2).max(120),
  yearlyPriceEtb: z.number().int().min(0).max(50_000_000),
  active: z.boolean().default(true),
  featureKeys: z.array(z.string().min(1)).min(1),
});
export type UpsertPlanRequest = z.infer<typeof UpsertPlanRequestSchema>;

export const CreateOrganizationRequestSchema = z.object({
  name: z.string().trim().min(2).max(160),
  type: z.string().trim().min(2).max(64),
  region: z.string().trim().min(2).max(80),
  contactName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(4).max(40),
  planKey: z.string().trim().min(1).max(64).default('standard'),
});
export type CreateOrganizationRequest = z.infer<typeof CreateOrganizationRequestSchema>;

export const LicenceFeatureStateSchema = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  source: z.enum(['plan', 'manual']),
  reason: z.string().nullable(),
});
export type LicenceFeatureState = z.infer<typeof LicenceFeatureStateSchema>;

export const PaymentSummarySchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  organizationName: z.string().optional(),
  planId: z.string().uuid(),
  planName: z.string(),
  amountEtb: z.number().int(),
  method: PaymentMethodSchema,
  providerReference: z.string(),
  status: PaymentStatusSchema,
  hasReceipt: z.boolean(),
  transactionNumber: z.string().nullable(),
  transferDate: z.string().nullable(),
  verifiedByEmail: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  createdAt: z.string(),
});
export type PaymentSummary = z.infer<typeof PaymentSummarySchema>;

export const OrganizationSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  type: z.string(),
  region: z.string(),
  contactName: z.string(),
  email: z.string().email(),
  phone: z.string(),
  status: OrganizationStatusSchema,
  licenceStatus: LicenceStatusSchema,
  planName: z.string().nullable(),
  endsAt: z.string().nullable(),
  createdAt: z.string(),
});
export type OrganizationSummary = z.infer<typeof OrganizationSummarySchema>;

export const OrganizationDetailSchema = z.object({
  organization: OrganizationSummarySchema,
  licence: z
    .object({
      id: z.string().uuid(),
      planId: z.string().uuid(),
      planKey: z.string(),
      planName: z.string(),
      yearlyPriceEtb: z.number().int(),
      status: LicenceStatusSchema,
      startsAt: z.string().nullable(),
      endsAt: z.string().nullable(),
      daysRemaining: z.number().int().nullable(),
      renewalReminder: z.enum(['none', '60_days', '30_days', 'expired']),
    })
    .nullable(),
  features: z.array(LicenceFeatureStateSchema),
  payments: z.array(PaymentSummarySchema),
});
export type OrganizationDetail = z.infer<typeof OrganizationDetailSchema>;

export const ToggleFeatureRequestSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().trim().min(3).max(400),
});

export const OrgStatusUpdateRequestSchema = z.object({
  status: OrganizationStatusSchema,
  reason: z.string().trim().min(3).max(400),
});

export const ExtendLicenceRequestSchema = z.object({
  days: z.number().int().min(1).max(1095),
  reason: z.string().trim().min(3).max(400),
});
