import { CategorySchema, LanguageSchema, ScriptSchema } from '@safe-path/shared';
import { z } from 'zod';
import { AiIntentSchema, SupportCardIdSchema } from '../../lib/llm/outputFilter.js';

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
  mode: z.enum(['disabled', 'rules', 'llm']),
  message: z.string().min(1),
  status: z.enum(['ok', 'unavailable']),
  source: z.enum(['llm', 'rules', 'fallback']),
  ai_label: z.literal('AI'),
  talk_to_person: z.literal(true),
  category: CategorySchema,
  intent: AiIntentSchema.default('triage'),
  support_card_id: SupportCardIdSchema.optional(),
  understood: z.string().min(1),
  open_clock: z.boolean().default(false),
  show_picture_cards: z.boolean().default(false),
  tfgbv_subtype: z.string().optional(),
  danger: z.boolean(),
  danger_signals: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  content_ids: z.array(z.string()),
  contentIds: z.array(z.string()),
  needs_clarification: z.boolean(),
  routing_mode: z.enum(['proceed', 'confirm', 'picture_cards']),
  script: ScriptSchema,
  language: LanguageSchema,
});

export type AiClassifyResponse = z.infer<typeof AiClassifyResponseSchema>;
