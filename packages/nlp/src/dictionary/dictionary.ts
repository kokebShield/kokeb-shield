import type { Category, Language } from '@safe-path/shared';
import dangerData from '../../data/danger.json' with { type: 'json' };
import euphemismData from '../../data/euphemisms.json' with { type: 'json' };
import slangData from '../../data/slang.json' with { type: 'json' };
import translitData from '../../data/translit-map.json' with { type: 'json' };

export interface DangerEntry {
  id: string;
  phrase: string;
  category: Category;
  language: Language;
  status: 'draft' | 'reviewed';
  TODO_REVIEW: boolean;
}

export interface SlangEntry {
  id: string;
  term: string;
  canonical: string;
  category: Category;
  tfgbv_subtype?: string;
  language: Language;
  status: 'draft' | 'reviewed';
  TODO_REVIEW: boolean;
}

export interface EuphemismEntry {
  id: string;
  phrase: string;
  canonical: string;
  category: Category;
  tfgbv_subtype?: string;
  language: Language;
  status: 'draft' | 'reviewed';
  TODO_REVIEW: boolean;
}

export interface TranslitEntry {
  id: string;
  latin_variants: string[];
  canonical_latin: string;
  category: Category;
  language: Language;
  status: 'draft' | 'reviewed';
  TODO_REVIEW: boolean;
}

function isPlaceholder(text: string): boolean {
  return text.startsWith('TODO_REVIEW');
}

export function getActiveDangerEntries(): DangerEntry[] {
  return (dangerData as DangerEntry[]).filter((e) => !isPlaceholder(e.phrase));
}

export function getActiveSlangEntries(): SlangEntry[] {
  return (slangData as SlangEntry[]).filter((e) => !isPlaceholder(e.term));
}

export function getActiveEuphemismEntries(): EuphemismEntry[] {
  return (euphemismData as EuphemismEntry[]).filter((e) => !isPlaceholder(e.phrase));
}

export function getActiveTranslitEntries(): TranslitEntry[] {
  return (translitData as TranslitEntry[]).filter((e) => !isPlaceholder(e.canonical_latin));
}
