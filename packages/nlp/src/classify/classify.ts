import {
  AI_CONFIDENCE_CONFIRM_THRESHOLD,
  AI_CONFIDENCE_PROCEED_THRESHOLD,
  type Category,
  type Language,
  type Script,
} from '@safe-path/shared';
import type { DangerCheckResult } from '../danger/danger.js';
import {
  getActiveEuphemismEntries,
  getActiveSlangEntries,
  getActiveTranslitEntries,
} from '../dictionary/dictionary.js';
import { fuzzyMatchToken, type NormalizedText } from '../normalize/normalize.js';

export type RoutingMode = 'proceed' | 'confirm' | 'picture_cards';

export interface ClassifyResult {
  category: Category;
  tfgbv_subtype?: string;
  danger: boolean;
  danger_signals: string[];
  confidence: number;
  content_ids: string[];
  needs_clarification: boolean;
  routing_mode: RoutingMode;
  script: Script;
  language: Language;
}

interface KeywordRule {
  category: Category;
  tfgbv_subtype?: string;
  keywords: string[];
  content_ids: string[];
}

const KEYWORD_RULES: KeywordRule[] = [
  {
    category: 'sexual',
    keywords: ['rape', 'raped', 'sexual assault', 'sexually assaulted', 'touched without consent'],
    content_ids: ['care-sv-window-01', 'care-sv-psychosocial-02', 'helpline-placeholder-01'],
  },
  {
    category: 'tech_facilitated',
    tfgbv_subtype: 'device_monitoring',
    keywords: [
      'tracking my phone',
      'spyware',
      'reading my messages',
      'checks my phone',
      'location',
    ],
    content_ids: ['tech-abuse-monitoring-01', 'tech-abuse-accounts-02'],
  },
  {
    category: 'tech_facilitated',
    tfgbv_subtype: 'online_harassment',
    keywords: ['blackmail', 'intimate photos', 'leaked photos', 'threatening to post'],
    content_ids: ['tech-abuse-accounts-02', 'rights-reporting-01'],
  },
  {
    category: 'physical',
    keywords: ['hit', 'hitting', 'beat', 'beating', 'slap', 'choke', 'hurt me', 'bruise', 'unsafe'],
    content_ids: ['plan-step-safe-space-01', 'plan-step-bag-02', 'helpline-placeholder-01'],
  },
  {
    category: 'economic',
    keywords: ['money', 'salary', 'bank', 'locked out', 'wont let me work', 'took my cash'],
    content_ids: ['friction-cost-transport-01', 'rights-protection-02'],
  },
  {
    category: 'psychological',
    keywords: ['threaten', 'threatening', 'scared', 'afraid', 'insult', 'isolated'],
    content_ids: ['scenario-support-seek-02', 'helpline-placeholder-02'],
  },
  {
    category: 'harmful_practice',
    keywords: ['forced marriage', 'early marriage', 'fgm', 'cutting'],
    content_ids: ['rights-reporting-01', 'helpline-placeholder-01'],
  },
  {
    category: 'trafficking',
    keywords: ['trafficking', 'took my passport', 'smuggled', 'trapped'],
    content_ids: ['helpline-placeholder-01', 'rights-reporting-01'],
  },
  {
    category: 'child_safety',
    keywords: ['child', 'daughter', 'son', 'minor'],
    content_ids: ['helpline-placeholder-01', 'scenario-immediate-danger-01'],
  },
];

const CATEGORY_CONTENT_MAP: Record<Category, string[]> = {
  physical: ['plan-step-safe-space-01', 'plan-step-bag-02', 'helpline-placeholder-01'],
  sexual: ['care-sv-window-01', 'care-sv-psychosocial-02', 'helpline-placeholder-01'],
  psychological: ['scenario-support-seek-02', 'helpline-placeholder-02'],
  economic: ['friction-cost-transport-01', 'rights-protection-02'],
  harmful_practice: ['rights-reporting-01', 'helpline-placeholder-01'],
  tech_facilitated: ['tech-abuse-monitoring-01', 'tech-abuse-accounts-02'],
  trafficking: ['helpline-placeholder-01', 'rights-reporting-01'],
  child_safety: ['helpline-placeholder-01', 'scenario-immediate-danger-01'],
  unknown: ['scenario-support-seek-02', 'helpline-placeholder-02'],
};

function getRoutingMode(confidence: number): {
  routing_mode: RoutingMode;
  needs_clarification: boolean;
} {
  if (confidence >= AI_CONFIDENCE_PROCEED_THRESHOLD) {
    return { routing_mode: 'proceed', needs_clarification: false };
  }
  if (confidence >= AI_CONFIDENCE_CONFIRM_THRESHOLD) {
    return { routing_mode: 'confirm', needs_clarification: true };
  }
  return { routing_mode: 'picture_cards', needs_clarification: true };
}

export function classifyMessage(
  norm: NormalizedText,
  dangerResult: DangerCheckResult,
): ClassifyResult {
  const scores = new Map<Category, number>();
  let matchedSubtype: string | undefined;

  // Apply transliteration fuzzy matching to expand normalized tokens.
  const translitEntries = getActiveTranslitEntries();
  const expandedTokens = [...norm.tokens];
  for (const token of norm.tokens) {
    for (const entry of translitEntries) {
      const matched = fuzzyMatchToken(token, entry.latin_variants);
      if (matched) {
        expandedTokens.push(entry.canonical_latin);
      }
    }
  }
  const expandedText = expandedTokens.join(' ');

  // 1. Slang & euphemism dictionary matches
  for (const slang of getActiveSlangEntries()) {
    if (expandedText.includes(slang.term.toLowerCase())) {
      scores.set(slang.category, (scores.get(slang.category) ?? 0) + 0.65);
      if (slang.tfgbv_subtype && !matchedSubtype) {
        matchedSubtype = slang.tfgbv_subtype;
      }
    }
  }

  for (const euph of getActiveEuphemismEntries()) {
    if (expandedText.includes(euph.phrase.toLowerCase())) {
      scores.set(euph.category, (scores.get(euph.category) ?? 0) + 0.6);
      if (euph.tfgbv_subtype && !matchedSubtype) {
        matchedSubtype = euph.tfgbv_subtype;
      }
    }
  }

  // 2. Keyword rules
  for (const rule of KEYWORD_RULES) {
    let hits = 0;
    for (const kw of rule.keywords) {
      if (expandedText.includes(kw)) {
        hits++;
      }
    }
    if (hits > 0) {
      const increment = Math.min(0.9, 0.55 + (hits - 1) * 0.2);
      scores.set(rule.category, (scores.get(rule.category) ?? 0) + increment);
      if (rule.tfgbv_subtype && !matchedSubtype) {
        matchedSubtype = rule.tfgbv_subtype;
      }
    }
  }

  // 3. Pick top category
  let bestCategory: Category = 'unknown';
  let bestScore = 0;
  for (const [cat, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  // Danger always routes to helplines FIRST regardless of other classification.
  if (dangerResult.danger) {
    const finalCategory: Category =
      bestCategory !== 'unknown' ? bestCategory : (dangerResult.primaryCategory ?? 'physical');
    const confidence = Math.max(0.85, Math.min(1, bestScore));
    const categoryIds = CATEGORY_CONTENT_MAP[finalCategory] ?? [];
    const mergedIds = Array.from(new Set([...dangerResult.helpline_ids, ...categoryIds]));

    const result: ClassifyResult = {
      category: finalCategory,
      danger: true,
      danger_signals: dangerResult.danger_signals,
      confidence,
      content_ids: mergedIds,
      needs_clarification: false,
      routing_mode: 'proceed',
      script: norm.script,
      language: norm.language,
    };
    if (matchedSubtype) {
      result.tfgbv_subtype = matchedSubtype;
    }
    return result;
  }

  const confidence = Math.min(0.95, Math.max(0.2, bestScore));
  const { routing_mode, needs_clarification } = getRoutingMode(confidence);
  const contentIds = CATEGORY_CONTENT_MAP[bestCategory] ?? CATEGORY_CONTENT_MAP.unknown;

  const result: ClassifyResult = {
    category: bestCategory,
    danger: false,
    danger_signals: [],
    confidence,
    content_ids: [...contentIds],
    needs_clarification,
    routing_mode,
    script: norm.script,
    language: norm.language,
  };
  if (matchedSubtype) {
    result.tfgbv_subtype = matchedSubtype;
  }
  return result;
}
