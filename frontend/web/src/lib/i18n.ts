import { defaultLocaleResources, isTranslationPending } from '@safe-path/content';
import type { Language } from '@safe-path/shared';
import enUi from '../../../../packages/content/locales/en/ui.json';

export type UiStrings = typeof enUi;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeWithFallback<T extends Record<string, unknown>>(
  base: T,
  override: Record<string, unknown>,
): T {
  const result: Record<string, unknown> = { ...base };
  for (const [key, val] of Object.entries(override)) {
    if (
      key === 'status' ||
      key === 'TODO_REVIEW' ||
      key === 'reviewed_by' ||
      key === 'reviewed_at'
    ) {
      continue;
    }
    const baseVal = result[key];
    if (isPlainObject(baseVal) && isPlainObject(val)) {
      result[key] = mergeWithFallback(baseVal, val);
    } else if (typeof val === 'string' && val.trim().length > 0) {
      result[key] = val;
    }
  }
  return result as T;
}

/**
 * Returns reviewed UI strings for `language`, falling back to English for
 * draft/unreviewed locales or any missing keys (R10: never machine-translate).
 */
export function getLocaleUi(language: Language): UiStrings {
  if (isTranslationPending(language)) {
    return enUi;
  }
  const resource = defaultLocaleResources[language];
  if (!resource || resource.status !== 'reviewed') {
    return enUi;
  }
  return mergeWithFallback(enUi, resource as Record<string, unknown>);
}

export function tUi(language: Language, dottedKey: string, fallback?: string): string {
  const ui = getLocaleUi(language) as unknown as Record<string, unknown>;
  const parts = dottedKey.split('.');
  let current: unknown = ui;
  for (const part of parts) {
    if (!isPlainObject(current)) {
      current = undefined;
      break;
    }
    current = current[part];
  }
  return typeof current === 'string' ? current : (fallback ?? dottedKey);
}

export { isTranslationPending };
