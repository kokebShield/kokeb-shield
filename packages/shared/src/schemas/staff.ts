import { z } from 'zod';
import {
  AlertKindSchema,
  CapacityStatusSchema,
  PassportStatusSchema,
  ReferralStatusSchema,
  ServiceTypeSchema,
  StaffRoleSchema,
} from '../enums.js';

export const ReferralCreateRequestSchema = z.object({
  passportId: z.string().uuid(),
  toServiceId: z.string().min(1).max(64),
});
export type ReferralCreateRequest = z.infer<typeof ReferralCreateRequestSchema>;

export const ReferralResponseSchema = z.object({
  id: z.string().uuid(),
  passportId: z.string().uuid(),
  fromServiceId: z.string().min(1).max(64),
  toServiceId: z.string().min(1).max(64),
  status: ReferralStatusSchema,
  createdAt: z.string().datetime(),
});
export type ReferralResponse = z.infer<typeof ReferralResponseSchema>;

export const CapacityUpdateRequestSchema = z.object({
  capacity_status: CapacityStatusSchema,
});
export type CapacityUpdateRequest = z.infer<typeof CapacityUpdateRequestSchema>;

export const CapacityUpdateResponseSchema = z.object({
  id: z.string().min(1).max(64),
  capacity_status: CapacityStatusSchema,
  updatedAt: z.string().datetime(),
});
export type CapacityUpdateResponse = z.infer<typeof CapacityUpdateResponseSchema>;

export const GapsQuerySchema = z.object({
  region: z.string().min(1).max(80).optional(),
});
export type GapsQuery = z.infer<typeof GapsQuerySchema>;

export const GapCellSchema = z.object({
  region: z.string().min(1).max(80),
  serviceType: ServiceTypeSchema,
  count: z.number().int().min(0).nullable(),
  suppressed: z.boolean(),
});
export type GapCell = z.infer<typeof GapCellSchema>;

export const GapsResponseSchema = z.object({
  kMin: z.number().int().min(1),
  cells: z.array(GapCellSchema),
  generatedAt: z.string().datetime(),
});
export type GapsResponse = z.infer<typeof GapsResponseSchema>;

export const AuditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AuditQuery = z.infer<typeof AuditQuerySchema>;

export const AuditLogItemSchema = z.object({
  id: z.string().uuid(),
  actorStaffId: z.string().uuid().nullable(),
  action: z.string().min(1).max(80),
  objectType: z.string().min(1).max(64),
  objectId: z.string().min(1).max(64),
  at: z.string().datetime(),
});
export type AuditLogItem = z.infer<typeof AuditLogItemSchema>;

export const AuditResponseSchema = z.object({
  items: z.array(AuditLogItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
});
export type AuditResponse = z.infer<typeof AuditResponseSchema>;

export const StaffStreamEventSchema = z.object({
  event: z.enum(['heartbeat', 'referral.created', 'alert.created', 'passport.updated']),
  id: z.string().min(1),
  at: z.string().datetime(),
  data: z.object({
    regionCoarse: z.string().optional(),
    kind: AlertKindSchema.optional(),
    serviceId: z.string().optional(),
    status: PassportStatusSchema.optional(),
  }),
});
export type StaffStreamEvent = z.infer<typeof StaffStreamEventSchema>;

export const ReferralListResponseSchema = z.object({
  items: z.array(ReferralResponseSchema),
});
export type ReferralListResponse = z.infer<typeof ReferralListResponseSchema>;

export const ReferralIdParamsSchema = z.object({
  id: z.string().uuid(),
});
export type ReferralIdParams = z.infer<typeof ReferralIdParamsSchema>;

export const ReferralStatusUpdateRequestSchema = z.object({
  status: z.enum(['accepted', 'declined', 'completed']),
});
export type ReferralStatusUpdateRequest = z.infer<typeof ReferralStatusUpdateRequestSchema>;

export const ReferralStatusUpdateResponseSchema = z.object({
  id: z.string().uuid(),
  passportId: z.string().uuid(),
  fromServiceId: z.string().min(1).max(64),
  toServiceId: z.string().min(1).max(64),
  status: ReferralStatusSchema,
  updatedAt: z.string().datetime(),
});
export type ReferralStatusUpdateResponse = z.infer<typeof ReferralStatusUpdateResponseSchema>;

export const StaffAdminUserSummarySchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().min(1).max(64),
  role: StaffRoleSchema,
  email: z.string().email(),
  active: z.boolean(),
  lockedUntil: z.string().datetime().nullable(),
  mfaLockedUntil: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type StaffAdminUserSummary = z.infer<typeof StaffAdminUserSummarySchema>;

export const StaffAdminUsersResponseSchema = z.object({
  items: z.array(StaffAdminUserSummarySchema),
});
export type StaffAdminUsersResponse = z.infer<typeof StaffAdminUsersResponseSchema>;

export const StaffAdminUserIdParamsSchema = z.object({
  id: z.string().uuid(),
});
export type StaffAdminUserIdParams = z.infer<typeof StaffAdminUserIdParamsSchema>;

export const StaffAdminCreateUserRequestSchema = z.object({
  email: z.string().trim().email().max(160),
  role: StaffRoleSchema,
  serviceId: z.string().min(1).max(64),
  password: z.string().min(10).max(128),
});
export type StaffAdminCreateUserRequest = z.infer<typeof StaffAdminCreateUserRequestSchema>;

export const StaffAdminCreateUserResponseSchema = z.object({
  user: StaffAdminUserSummarySchema,
  totpSecret: z.string().min(16),
  otpauthUri: z.string().min(1),
});
export type StaffAdminCreateUserResponse = z.infer<typeof StaffAdminCreateUserResponseSchema>;

export const StaffAdminUpdateUserRequestSchema = z
  .object({
    active: z.boolean().optional(),
    unlock: z.boolean().optional(),
    rotateTotp: z.boolean().optional(),
    resetPassword: z.string().min(10).max(128).optional(),
  })
  .refine(
    (val) =>
      val.active !== undefined ||
      val.unlock !== undefined ||
      val.rotateTotp !== undefined ||
      val.resetPassword !== undefined,
    { message: 'At least one update field is required' },
  );
export type StaffAdminUpdateUserRequest = z.infer<typeof StaffAdminUpdateUserRequestSchema>;

export const StaffAdminUpdateUserResponseSchema = z.object({
  user: StaffAdminUserSummarySchema,
  totpSecret: z.string().min(16).optional(),
  otpauthUri: z.string().min(1).optional(),
});
export type StaffAdminUpdateUserResponse = z.infer<typeof StaffAdminUpdateUserResponseSchema>;
