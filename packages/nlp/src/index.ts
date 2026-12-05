// OWNER: Sosena | TASK: D7
import type { Language } from '@safe-path/shared';
import { classifyMessage, type ClassifyResult } from './classify/classify.js';
import { checkDanger } from './danger/danger.js';
import { normalizeText } from './normalize/normalize.js';
import { redactPII, type RedactResult } from './redact/redact.js';

export type { ClassifyResult, RoutingMode } from './classify/classify.js';
export type { RedactResult } from './redact/redact.js';

export interface AnalyzeMessageOptions {
  languageHint?: Language;
}

export interface AnalyzeMessageResult extends ClassifyResult {
  redactedText: string;
  redactedCount: number;
}

/**
 * On-device rules pipeline: normalize -> danger check -> rules classify -> redact.
 * Runs in both browser and Node with zero network calls and zero logging.
 */
export function analyzeMessage(
  input: string,
  options: AnalyzeMessageOptions = {},
): AnalyzeMessageResult {
  const normalized = normalizeText(input, options.languageHint);
  const dangerResult = checkDanger(normalized);
  const classified = classifyMessage(normalized, dangerResult);
  const redacted: RedactResult = redactPII(input);

  return {
    ...classified,
    redactedText: redacted.redactedText,
    redactedCount: redacted.redactedCount,
  };
}
