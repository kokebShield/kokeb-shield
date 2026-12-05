import type { Language } from '@safe-path/shared';
import womenRightsJson from '../women-rights-ethiopia.json' with { type: 'json' };

export type LocalizedStrings = Record<Language, string>;

export interface RightsSituation {
  id: string;
  t: LocalizedStrings;
  rights: string[];
  limits: string[];
  steps: string[];
  safety?: boolean;
}

export interface RightsEntry {
  id: string;
  origin: 'pdf' | 'new_draft';
  sit: string[];
  t: LocalizedStrings;
  d: LocalizedStrings;
  src: Array<[string, string]>;
  limits?: string[];
}

export interface KnownGapEntry {
  id: string;
  origin: 'pdf' | 'new_draft';
  t: LocalizedStrings;
  d: LocalizedStrings;
  src: Array<[string, string]>;
}

export interface MythFactEntry {
  id: string;
  origin: 'pdf' | 'new_draft';
  related: string[];
  myth: LocalizedStrings;
  fact: LocalizedStrings;
  src: Array<[string, string]>;
}

export interface NextStepEntry {
  kind: 'call' | 'place' | 'advice';
  number?: string;
  lookup?: string;
  t: LocalizedStrings;
  src?: string[];
}

export interface WomenRightsPack {
  meta: {
    name: string;
    event: string;
    version: string;
    date: string;
    languages: Language[];
    language_names: Record<Language, string>;
    review_status: Record<
      Language,
      { status: string; reviewer: string | null; reviewed_on: string | null }
    >;
    rule: string;
  };
  ui: {
    app_title: LocalizedStrings;
    disclaimer: LocalizedStrings;
    help_line: LocalizedStrings;
    labels: {
      right: LocalizedStrings;
      what_it_means: LocalizedStrings;
      source: LocalizedStrings;
      article_abbr: LocalizedStrings;
      limits: LocalizedStrings;
      next_step: LocalizedStrings;
      myth: LocalizedStrings;
      fact: LocalizedStrings;
      last_verified: LocalizedStrings;
      quick_exit: LocalizedStrings;
      free: LocalizedStrings;
    };
  };
  laws: Record<string, LocalizedStrings>;
  situations: RightsSituation[];
  next_steps: Record<string, NextStepEntry>;
  rights: RightsEntry[];
  known_gaps: KnownGapEntry[];
  myths: MythFactEntry[];
  safety_tips: {
    origin: string;
    note: string;
    items: Array<{ id: string; t: LocalizedStrings }>;
  };
  sources: string[];
}

export const WOMEN_RIGHTS_PACK = womenRightsJson as unknown as WomenRightsPack;

export function pickRightsText(map: LocalizedStrings, lang: Language): string {
  return map[lang] || map.en;
}

export function formatLawCitation(
  pair: [string, string],
  lang: Language,
  pack: WomenRightsPack = WOMEN_RIGHTS_PACK,
): string {
  const [lawKey, article] = pair;
  const lawTitle = pack.laws[lawKey]?.[lang] ?? pack.laws[lawKey]?.en ?? lawKey;
  if (!article) return lawTitle;
  const artLabel = pack.ui.labels.article_abbr[lang] ?? 'Art.';
  return `${lawTitle} (${artLabel} ${article})`;
}
