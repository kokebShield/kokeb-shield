import { z } from 'zod';
import { AlertKindSchema, AlertStatusSchema, LanguageSchema } from '../enums.js';

export const VoiceTtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(160),
  language: LanguageSchema,
  speakerName: z.string().trim().min(1).max(32).default('Selam'),
});
export type VoiceTtsRequest = z.infer<typeof VoiceTtsRequestSchema>;

export const VoiceTtsResponseSchema = z.object({
  audioBase64: z.string().min(1),
  mimeType: z.literal('audio/wav'),
});
export type VoiceTtsResponse = z.infer<typeof VoiceTtsResponseSchema>;

export const UssdRequestSchema = z.object({
  sessionId: z.string().trim().min(1).max(64),
  serviceCode: z.string().trim().min(1).max(32),
  text: z.string().max(160).default(''),
});
export type UssdRequest = z.infer<typeof UssdRequestSchema>;

export const UssdResponseSchema = z.object({
  simulated: z.literal(true),
  directive: z.enum(['CON', 'END']),
  message: z.string().min(1),
  contentIds: z.array(z.string().min(1)),
});
export type UssdResponse = z.infer<typeof UssdResponseSchema>;

export const UssdSimulatorRequestSchema = z.object({
  sessionId: z.string().trim().min(1).max(64),
  input: z.string().max(160).default(''),
});
export type UssdSimulatorRequest = z.infer<typeof UssdSimulatorRequestSchema>;

export const UssdSimulatorResponseSchema = z.object({
  screen: z.string().min(1).max(160),
  end: z.boolean(),
});
export type UssdSimulatorResponse = z.infer<typeof UssdSimulatorResponseSchema>;

export const SmsInboundRequestSchema = z.object({
  keyword: z.string().trim().min(1).max(64),
  locale: LanguageSchema.optional(),
});
export type SmsInboundRequest = z.infer<typeof SmsInboundRequestSchema>;

export const SmsInboundResponseSchema = z.object({
  simulated: z.literal(true),
  reply: z.string().min(1),
  contentIds: z.array(z.string().min(1)),
});
export type SmsInboundResponse = z.infer<typeof SmsInboundResponseSchema>;

export const AlertCreateRequestSchema = z.object({
  kind: AlertKindSchema,
  regionCoarse: z.string().trim().min(2).max(64),
});
export type AlertCreateRequest = z.infer<typeof AlertCreateRequestSchema>;

export const AlertCreateResponseSchema = z.object({
  id: z.string().uuid(),
  kind: AlertKindSchema,
  regionCoarse: z.string().min(2).max(64),
  status: AlertStatusSchema,
  simulated: z.literal(true),
  notice: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type AlertCreateResponse = z.infer<typeof AlertCreateResponseSchema>;

export const StaffAlertsQuerySchema = z.object({
  status: AlertStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type StaffAlertsQuery = z.infer<typeof StaffAlertsQuerySchema>;

export const StaffAlertItemSchema = z.object({
  id: z.string().uuid(),
  kind: AlertKindSchema,
  regionCoarse: z.string().min(2).max(64),
  status: AlertStatusSchema,
  createdAt: z.string().datetime(),
});
export type StaffAlertItem = z.infer<typeof StaffAlertItemSchema>;

export const StaffAlertsResponseSchema = z.object({
  items: z.array(StaffAlertItemSchema),
});
export type StaffAlertsResponse = z.infer<typeof StaffAlertsResponseSchema>;

export const AlertIdParamsSchema = z.object({
  id: z.string().uuid(),
});
export type AlertIdParams = z.infer<typeof AlertIdParamsSchema>;

export const AlertStatusUpdateRequestSchema = z.object({
  status: z.enum(['acknowledged', 'resolved']),
});
export type AlertStatusUpdateRequest = z.infer<typeof AlertStatusUpdateRequestSchema>;

export const AlertStatusUpdateResponseSchema = z.object({
  id: z.string().uuid(),
  kind: AlertKindSchema,
  regionCoarse: z.string().min(2).max(64),
  status: AlertStatusSchema,
  createdAt: z.string().datetime(),
});
export type AlertStatusUpdateResponse = z.infer<typeof AlertStatusUpdateResponseSchema>;
