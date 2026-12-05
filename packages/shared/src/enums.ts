import { z } from 'zod';

export const LanguageSchema = z.enum(['en', 'am', 'om', 'ti']);
export type Language = z.infer<typeof LanguageSchema>;

export const ScriptSchema = z.enum(['geez', 'latin', 'mixed']);
export type Script = z.infer<typeof ScriptSchema>;

export const ContentStatusSchema = z.enum(['draft', 'reviewed']);
export type ContentStatus = z.infer<typeof ContentStatusSchema>;

// Alias preserved for existing workspace imports.
export const ReviewStatusSchema = ContentStatusSchema;
export type ReviewStatus = ContentStatus;

export const CategorySchema = z.enum([
  'physical',
  'sexual',
  'psychological',
  'economic',
  'harmful_practice',
  'tech_facilitated',
  'trafficking',
  'child_safety',
  'unknown',
]);
export type Category = z.infer<typeof CategorySchema>;

export const ContentDrawerSchema = z.enum([
  'immediate_safety',
  'support_options',
  'rights',
  'digital_safety',
]);
export type ContentDrawer = z.infer<typeof ContentDrawerSchema>;

export const ContentTypeSchema = z.enum([
  'helpline',
  'scenario',
  'plan_step',
  'care_item',
  'rights_card',
  'friction_card',
  'tech_abuse_item',
]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const PassportStatusSchema = z.enum([
  'issued',
  'redeemed',
  'accepted',
  'referred',
  'closed',
  'expired',
  'revoked',
]);
export type PassportStatus = z.infer<typeof PassportStatusSchema>;

export const ReferralStatusSchema = z.enum(['pending', 'accepted', 'declined', 'completed']);
export type ReferralStatus = z.infer<typeof ReferralStatusSchema>;

export const StaffRoleSchema = z.enum([
  'nurse',
  'shelter_coordinator',
  'legal_officer',
  'counsellor',
  'responder',
  'admin',
  'org_user',
]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const ServiceTypeSchema = z.enum([
  'one_stop_centre',
  'health_facility',
  'shelter',
  'specialised_police_unit',
  'free_legal_aid',
  'psychosocial',
  'hotline',
  'livelihood',
]);
export type ServiceType = z.infer<typeof ServiceTypeSchema>;

export const CapacityStatusSchema = z.enum(['available', 'limited', 'full', 'paused']);
export type CapacityStatus = z.infer<typeof CapacityStatusSchema>;

export const AlertKindSchema = z.enum(['duress', 'sos', 'checkin']);
export type AlertKind = z.infer<typeof AlertKindSchema>;

export const AlertStatusSchema = z.enum(['open', 'acknowledged', 'resolved']);
export type AlertStatus = z.infer<typeof AlertStatusSchema>;

export const ConsentScopeSchema = z.enum([
  'triage_summary',
  'referral_routing',
  'care_notes',
  'follow_up_preferences',
]);
export type ConsentScope = z.infer<typeof ConsentScopeSchema>;

export const PassportEventTypeSchema = z.enum([
  'issued',
  'status_checked',
  'redeemed',
  'status_updated',
  'referred',
  'revoked',
  'expired',
]);
export type PassportEventType = z.infer<typeof PassportEventTypeSchema>;

export const AiCategorySchema = z.enum([
  'immediate_safety',
  'health_care',
  'shelter',
  'legal_aid',
  'psychosocial',
  'tech_safety',
  'general_info',
  'uncertain',
]);
export type AiCategory = z.infer<typeof AiCategorySchema>;

export const ScriptTypeSchema = z.enum(['latin', 'ethiopic', 'mixed']);
export type ScriptType = z.infer<typeof ScriptTypeSchema>;

export const ErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'REQUEST_ERROR',
  'UNAUTHORIZED',
  'MFA_REQUIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'GONE',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'ACCOUNT_LOCKED',
  'INVALID_TRANSITION',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
