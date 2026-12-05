import { z } from 'zod';
import { CategorySchema, LanguageSchema, ScriptSchema } from '../enums.js';

export const AiClassifyRequestSchema = z.union([
  z.object({
    text: z.string().trim().min(1).max(2000),
    language: LanguageSchema.optional(),
    smartAssistOptIn: z.boolean().default(false),
  }),
  z.object({
    scrubbed_text: z.string().min(1).max(1000),
    smart_assist_enabled: z.boolean(),
    user_previewed_scrubbed: z.boolean(),
    rules_confidence: z.number().min(0).max(1),
    language_hint: LanguageSchema.optional(),
    session_id: z.string().min(1).max(128),
  }),
]);
export type AiClassifyRequest = z.infer<typeof AiClassifyRequestSchema>;

export const AiClassifyResponseSchema = z.object({
  mode: z.enum(['disabled', 'rules', 'llm']).optional(),
  status: z.enum(['ok', 'unavailable']).optional(),
  source: z.enum(['llm', 'rules', 'fallback']).optional(),
  message: z.string().min(1).optional(),
  ai_label: z.literal('AI').optional(),
  talk_to_person: z.literal(true).optional(),
  category: CategorySchema,
  tfgbv_subtype: z.string().optional(),
  danger: z.boolean(),
  danger_signals: z.array(z.string()).optional(),
  confidence: z.number().min(0).max(1),
  content_ids: z.array(z.string()).optional(),
  contentIds: z.array(z.string()).optional(),
  needs_clarification: z.boolean().optional(),
  routing_mode: z.enum(['proceed', 'confirm', 'picture_cards']).optional(),
  script: ScriptSchema,
  language: LanguageSchema,
});
export type AiClassifyResponse = z.infer<typeof AiClassifyResponseSchema>;
