// OWNER: Jemmy | TASK: A2 / A4
import { z } from 'zod';
import { CapacityStatusSchema, LanguageSchema, ServiceTypeSchema } from '../enums.js';

export const ServiceNamesSchema = z.object({
  en: z.string().min(1),
  am: z.string().min(1),
  om: z.string().min(1),
  ti: z.string().min(1),
});
export type ServiceNames = z.infer<typeof ServiceNamesSchema>;

export const ServiceSchema = z.object({
  id: z.string().min(1).max(64),
  type: ServiceTypeSchema,
  names: ServiceNamesSchema,
  region: z.string().min(1).max(80),
  zone: z.string().min(1).max(80),
  woreda: z.string().min(1).max(80),
  landmark: z.string().min(1).max(160),
  phone_public: z.string().min(1).max(40),
  hours: z.string().min(1).max(120),
  languages: z.array(LanguageSchema).min(1),
  female_staff: z.boolean(),
  accessibility: z.array(z.string().min(1)).default([]),
  capacity_status: CapacityStatusSchema,
  source: z.string().min(1).max(120),
  verified_by: z.string().nullable(),
  verified_at: z.string().nullable(),
  synthetic: z.boolean(),
  content_ids: z.array(z.string().min(1)).default([]),
});
export type Service = z.infer<typeof ServiceSchema>;

export const ServiceListQuerySchema = z.object({
  type: ServiceTypeSchema.optional(),
  region: z.string().min(1).max(80).optional(),
  language: LanguageSchema.optional(),
  capacity_status: CapacityStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ServiceListQuery = z.infer<typeof ServiceListQuerySchema>;
export const ServiceIdParamsSchema = z.object({ id: z.string().min(1).max(64) });
export type ServiceIdParams = z.infer<typeof ServiceIdParamsSchema>;
export const ServiceListResponseSchema = z.object({
  items: z.array(ServiceSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  synthetic: z.boolean(),
});
export type ServiceListResponse = z.infer<typeof ServiceListResponseSchema>;
export const ServiceDetailResponseSchema = z.object({ service: ServiceSchema });
export type ServiceDetailResponse = z.infer<typeof ServiceDetailResponseSchema>;

export const ServiceCreateRequestSchema = z.object({
  id: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Service ID must use lowercase letters, numbers, or hyphens'),
  type: ServiceTypeSchema,
  names: ServiceNamesSchema,
  region: z.string().trim().min(1).max(80),
  zone: z.string().trim().min(1).max(80),
  woreda: z.string().trim().min(1).max(80),
  landmark: z.string().trim().min(1).max(160),
  phone_public: z.string().trim().min(1).max(40),
  hours: z.string().trim().min(1).max(120),
  languages: z.array(LanguageSchema).min(1),
  female_staff: z.boolean().default(true),
  accessibility: z.array(z.string().min(1)).default([]),
  capacity_status: CapacityStatusSchema.default('available'),
  source: z.string().trim().min(1).max(120),
  synthetic: z.boolean().default(false),
  content_ids: z.array(z.string().min(1)).default([]),
  verified: z.boolean().default(false),
});
export type ServiceCreateRequest = z.infer<typeof ServiceCreateRequestSchema>;

export const ServiceUpdateRequestSchema = z
  .object({
    type: ServiceTypeSchema.optional(),
    names: ServiceNamesSchema.optional(),
    region: z.string().trim().min(1).max(80).optional(),
    zone: z.string().trim().min(1).max(80).optional(),
    woreda: z.string().trim().min(1).max(80).optional(),
    landmark: z.string().trim().min(1).max(160).optional(),
    phone_public: z.string().trim().min(1).max(40).optional(),
    hours: z.string().trim().min(1).max(120).optional(),
    languages: z.array(LanguageSchema).min(1).optional(),
    female_staff: z.boolean().optional(),
    accessibility: z.array(z.string().min(1)).optional(),
    capacity_status: CapacityStatusSchema.optional(),
    source: z.string().trim().min(1).max(120).optional(),
    synthetic: z.boolean().optional(),
    content_ids: z.array(z.string().min(1)).optional(),
    verified: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one service field is required',
  });
export type ServiceUpdateRequest = z.infer<typeof ServiceUpdateRequestSchema>;
