import { CategorySchema, LanguageSchema, ScriptSchema } from '@safe-path/shared';
import { z } from 'zod';

export const AiIntentSchema = z.enum([
  'triage',
  'barrier',
  'time_box',
  'script',
  'glossary',
  'reporting_path',
  'time_window',
  'off_topic',
  'danger',
]);
export type AiIntent = z.infer<typeof AiIntentSchema>;

export const SupportCardIdSchema = z.enum([
  'how_it_works',
  'feel_safe',
  'health_care',
  'know_rights',
  'find_help',
  'protect_info',
  'phone_safety',
  'help_someone',
]);
export type SupportCardId = z.infer<typeof SupportCardIdSchema>;

export const LlmOutputSchema = z.object({
  category: CategorySchema,
  intent: AiIntentSchema.optional(),
  support_card_id: z.string().nullable().optional(),
  understood: z.string().min(1).max(500).nullable().optional(),
  open_clock: z.boolean().optional(),
  tfgbv_subtype: z.string().nullable().optional(),
  danger: z.boolean(),
  danger_signals: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  content_ids: z.array(z.string()),
  needs_clarification: z.boolean(),
  script: ScriptSchema,
  language: LanguageSchema,
});

export type LlmOutput = z.infer<typeof LlmOutputSchema>;

const PHONE_LIKE_RE = /(?:\+?\d[\d\s\-().]{4,}\d)/;
const EMAIL_LIKE_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const NAME_LIKE_RE = /\b(my name is|i am|called)\s+[A-Z][a-z]+/i;

function containsPii(text: string): boolean {
  return PHONE_LIKE_RE.test(text) || EMAIL_LIKE_RE.test(text) || NAME_LIKE_RE.test(text);
}

export function filterLlmOutput(
  rawText: string,
  reviewedContentIds: ReadonlySet<string>,
): LlmOutput | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    return null;
  }

  const validated = LlmOutputSchema.safeParse(parsedJson);
  if (!validated.success) {
    return null;
  }

  const data = validated.data;

  // Drop unknown or unreviewed content_ids and any ID containing PII.
  const safeContentIds = data.content_ids.filter(
    (id) => reviewedContentIds.has(id) && !containsPii(id),
  );

  // Filter out phone numbers / names / emails from string arrays.
  const safeDangerSignals = data.danger_signals.filter((s) => !containsPii(s));
  const safeSubtype =
    data.tfgbv_subtype && !containsPii(data.tfgbv_subtype) ? data.tfgbv_subtype : undefined;
  const safeUnderstood =
    data.understood && !containsPii(data.understood) ? data.understood : undefined;

  const filtered: LlmOutput = {
    category: data.category,
    danger: data.danger,
    danger_signals: safeDangerSignals,
    confidence: data.confidence,
    content_ids: safeContentIds,
    needs_clarification: data.needs_clarification,
    script: data.script,
    language: data.language,
  };
  if (data.intent) filtered.intent = data.intent;
  const parsedSupportCard = SupportCardIdSchema.safeParse(data.support_card_id);
  if (parsedSupportCard.success) filtered.support_card_id = parsedSupportCard.data;
  if (safeUnderstood) filtered.understood = safeUnderstood;
  if (data.open_clock !== undefined) filtered.open_clock = data.open_clock;
  if (safeSubtype) {
    filtered.tfgbv_subtype = safeSubtype;
  }
  return filtered;
}
