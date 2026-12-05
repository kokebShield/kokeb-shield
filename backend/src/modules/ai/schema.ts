import { CategorySchema, LanguageSchema, ScriptSchema } from '@safe-path/shared';
import { z } from 'zod';
import { ChatSuggestedActionSchema } from '../../lib/llm/chatFilter.js';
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

export const ChatTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(2000),
});

export const SituationSummarySchema = z.object({
  topic: z.string().max(80).optional(),
  immediateSafety: z.enum(['unknown', 'safe', 'unsafe']).optional(),
  childrenInvolved: z.boolean().optional(),
  injury: z.boolean().optional(),
  timeSinceIncident: z.enum(['within_72h', 'past_72h', 'ongoing', 'unknown']).optional(),
  desiredSupport: z.string().max(80).optional(),
});

export const AiChatRequestSchema = z.object({
  scrubbed_text: z.string().trim().min(1).max(2000),
  history: z.array(ChatTurnSchema).max(12).default([]),
  language_hint: LanguageSchema.optional(),
  situation_summary: SituationSummarySchema.optional(),
  session_id: z.string().min(1).max(128),
});

export type AiChatRequest = z.infer<typeof AiChatRequestSchema>;

export const AiChatResponseSchema = z.object({
  mode: z.enum(['disabled', 'rules', 'llm']),
  status: z.enum(['ok', 'unavailable']),
  source: z.enum(['llm', 'rules', 'fallback']),
  ai_label: z.literal('AI'),
  reply: z.string().min(1),
  language: LanguageSchema,
  content_ids: z.array(z.string()),
  follow_up_question: z.string().nullable(),
  suggested_actions: z.array(ChatSuggestedActionSchema),
  start_report: z.boolean(),
  needs_human: z.boolean(),
  risk_flag: z.boolean(),
  danger: z.boolean(),
  category: CategorySchema,
  retrieved_card_ids: z.array(z.string()),
});

export type AiChatResponse = z.infer<typeof AiChatResponseSchema>;

export const ReportEvidenceMetaSchema = z.object({
  id: z.string().min(1).max(80),
  fileType: z.string().min(1).max(80),
  addedAt: z.string().min(1).max(60),
  description: z.string().max(300),
  sha256: z.string().min(16).max(128),
});

export const ReportChecklistInputSchema = z.object({
  what_happened: z.string().max(2000).default('not provided'),
  when: z.string().max(300).default('not provided'),
  where: z.string().max(200).default('not provided'),
  who: z.string().max(200).default('not provided'),
  help_wanted: z.string().max(500).default('not provided'),
  audience: z.string().max(200).default('not provided'),
  injuries: z.string().max(300).optional(),
  children_involved: z.string().max(300).optional(),
  witnesses: z.string().max(300).optional(),
  previous_reports: z.string().max(300).optional(),
  safe_contact: z.string().max(300).optional(),
});

export const AiReportRequestSchema = z.object({
  checklist: ReportChecklistInputSchema,
  evidence_metadata: z.array(ReportEvidenceMetaSchema).max(20).default([]),
  language: LanguageSchema.default('en'),
  session_id: z.string().min(1).max(128),
});

export type AiReportRequest = z.infer<typeof AiReportRequestSchema>;

export const ReportDraftPayloadSchema = z.object({
  title: z.string().min(1).max(200),
  cover_note: z.string().min(1).max(600),
  summary: z.string().min(1).max(2000),
  timeline: z.array(z.string().max(400)).max(15),
  incident: z.object({
    description: z.string().max(2000),
    date: z.string().max(300),
    location_general: z.string().max(200),
    frequency: z.string().max(200),
  }),
  parties: z.object({
    relationship: z.string().max(200),
    name_token: z.string().max(120),
  }),
  injuries_reported: z.string().max(300),
  children_involved: z.string().max(300),
  witnesses: z.string().max(300),
  previous_reports: z.string().max(300),
  help_requested: z.array(z.string().max(200)).max(10),
  evidence: z.array(ReportEvidenceMetaSchema).max(20),
  safe_contact: z.string().max(300),
  risk_signals: z
    .array(
      z.object({
        signal: z.string().max(120),
        quoted_words: z.string().max(300),
      }),
    )
    .max(8),
  language: LanguageSchema,
});

export const AiReportResponseSchema = z.object({
  mode: z.enum(['disabled', 'rules', 'llm']),
  status: z.enum(['ok', 'unavailable']),
  source: z.enum(['llm', 'rules', 'fallback']),
  draft: ReportDraftPayloadSchema,
});

export type AiReportResponse = z.infer<typeof AiReportResponseSchema>;
