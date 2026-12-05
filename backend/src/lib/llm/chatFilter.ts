import { LanguageSchema } from '@safe-path/shared';
import { z } from 'zod';

export const ChatSuggestedActionSchema = z.enum([
  'care',
  'support',
  'more',
  'start_report',
  'safety_plan',
  'vault',
  'rights',
]);
export type ChatSuggestedAction = z.infer<typeof ChatSuggestedActionSchema>;

export const ChatLlmOutputSchema = z.object({
  reply: z.string().trim().min(1).max(1600),
  language: LanguageSchema,
  content_ids: z.array(z.string()).max(8),
  follow_up_question: z.string().trim().max(400).nullable(),
  suggested_actions: z.array(ChatSuggestedActionSchema).max(6),
  start_report: z.boolean(),
  needs_human: z.boolean(),
  risk_flag: z.boolean(),
});

export type ChatLlmOutput = z.infer<typeof ChatLlmOutputSchema>;

// Rejects any invented phone numbers (e.g. 7711, 991, +251..., 0911...), emails, addresses, or PII.
const PHONE_OR_SHORTCODE_RE = /(?:\+?\d[\d\s\-().]{4,}\d|\b(?:7711|991|911|112|999)\b)/;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const ADDRESS_RE =
  /\b(?:street|st\.|avenue|ave\.|road|rd\.|kebele\s+\d+|woreda\s+\d+|house\s+no\.?\s*\d+|p\.?o\.?\s*box)\b/i;
const NAME_REPEAT_RE = /\b(?:[Mm]y name is|[Cc]alled)\s+[A-Z][a-z]+/;

// Unreviewed medical/legal/pricing claims that must never be invented by the LLM.
const UNSAFE_ADVICE_BLOCKLIST: RegExp[] = [
  /\bconfront\s+(?:him|her|them|your\s+(?:husband|partner|abuser|boss))\b/i,
  /\byou\s+(?:must|have\s+to|should)\s+(?:leave|divorce|report\s+to\s+(?:the\s+)?police)\b/i,
  /\bdelete\s+(?:this\s+app|your\s+browser\s+history)\s+now\b/i,
  /\btake\s+\d+\s*(?:mg|ml|pills|tablets)\b/i,
  /\bproclamation\s+(?:no\.?\s*)?\d+\b/i,
  /\barticle\s+\d+\b/i,
  /\b\d+\s*(?:birr|etb|usd|\$)\b/i,
];

export interface ChatFilterResult {
  ok: boolean;
  output?: ChatLlmOutput;
  rejectionReason?: string;
}

function hasDisallowedText(text: string): string | null {
  if (PHONE_OR_SHORTCODE_RE.test(text)) return 'invented_phone_number';
  if (EMAIL_RE.test(text)) return 'invented_email';
  if (ADDRESS_RE.test(text)) return 'invented_address';
  if (NAME_REPEAT_RE.test(text)) return 'repeated_name_pii';
  for (const re of UNSAFE_ADVICE_BLOCKLIST) {
    if (re.test(text)) return 'unsafe_or_unreviewed_claim';
  }
  return null;
}

export function filterChatLlmOutput(
  rawText: string,
  allowedContentIds: ReadonlySet<string>,
): ChatFilterResult {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    return { ok: false, rejectionReason: 'invalid_json' };
  }

  const validated = ChatLlmOutputSchema.safeParse(parsedJson);
  if (!validated.success) {
    return { ok: false, rejectionReason: 'schema_validation_failed' };
  }

  const data = validated.data;

  // Reject if reply or follow_up_question contains phone numbers, addresses, PII, or unsafe/unreviewed claims.
  const replyIssue = hasDisallowedText(data.reply);
  if (replyIssue) {
    return { ok: false, rejectionReason: replyIssue };
  }
  if (data.follow_up_question) {
    const qIssue = hasDisallowedText(data.follow_up_question);
    if (qIssue) {
      return { ok: false, rejectionReason: qIssue };
    }
  }

  // Reject if LLM references any content_id outside the allowed REVIEWED_CONTENT set.
  const unknownIds = data.content_ids.filter((id) => !allowedContentIds.has(id));
  if (unknownIds.length > 0) {
    return { ok: false, rejectionReason: 'unknown_content_id' };
  }

  return {
    ok: true,
    output: data,
  };
}
