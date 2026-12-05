import type { Category } from '@safe-path/shared';
import { getActiveDangerEntries } from '../dictionary/dictionary.js';
import type { NormalizedText } from '../normalize/normalize.js';

export interface DangerCheckResult {
  danger: boolean;
  danger_signals: string[];
  primaryCategory: Category | null;
  helpline_ids: string[];
}

const DANGER_HELPLINE_IDS = [
  'helpline-placeholder-01',
  'helpline-placeholder-02',
  'scenario-immediate-danger-01',
  'plan-step-safe-space-01',
];

export function checkDanger(normalized: NormalizedText): DangerCheckResult {
  const entries = getActiveDangerEntries();
  const signals: string[] = [];
  let primaryCategory: Category | null = null;

  for (const entry of entries) {
    if (normalized.normalized.includes(entry.phrase.toLowerCase())) {
      signals.push(entry.id);
      if (primaryCategory === null) {
        primaryCategory = entry.category;
      }
    }
  }

  return {
    danger: signals.length > 0,
    danger_signals: signals,
    primaryCategory,
    helpline_ids: signals.length > 0 ? [...DANGER_HELPLINE_IDS] : [],
  };
}
