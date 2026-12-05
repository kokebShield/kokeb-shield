import type { Language } from '@safe-path/shared';
import i18next, { type i18n as I18nInstance } from 'i18next';
import amUi from '../locales/am/ui.json' with { type: 'json' };
import enUi from '../locales/en/ui.json' with { type: 'json' };
import omUi from '../locales/om/ui.json' with { type: 'json' };
import tiUi from '../locales/ti/ui.json' with { type: 'json' };

export type LocaleStatus = 'draft' | 'reviewed';

export interface LocaleFileData {
  status: LocaleStatus;
  TODO_REVIEW?: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
  [key: string]: unknown;
}

export type LocaleResourceMap = Record<Language, LocaleFileData>;

export const defaultLocaleResources: LocaleResourceMap = {
  en: enUi as LocaleFileData,
  am: amUi as LocaleFileData,
  om: omUi as LocaleFileData,
  ti: tiUi as LocaleFileData,
};

const METADATA_KEYS = new Set(['status', 'TODO_REVIEW', 'reviewed_by', 'reviewed_at']);

function extractTranslationStrings(data: LocaleFileData): Record<string, unknown> {
  // Draft locales must fall back to English completely; never expose draft metadata as UI keys.
  if (data.status !== 'reviewed') {
    return {};
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!METADATA_KEYS.has(key)) {
      clean[key] = value;
    }
  }
  return clean;
}

export function isTranslationPending(
  locale: Language,
  resources: LocaleResourceMap = defaultLocaleResources,
): boolean {
  if (locale === 'en') {
    return false;
  }
  const entry = resources[locale];
  return entry.status !== 'reviewed' || Boolean(entry.TODO_REVIEW);
}

export interface TranslationStatusInfo {
  locale: Language;
  status: LocaleStatus;
  isPending: boolean;
  noticeKey: 'badges.translation_pending';
}

export function getTranslationStatus(
  locale: Language,
  resources: LocaleResourceMap = defaultLocaleResources,
): TranslationStatusInfo {
  const entry = resources[locale];
  return {
    locale,
    status: entry.status,
    isPending: isTranslationPending(locale, resources),
    noticeKey: 'badges.translation_pending',
  };
}

export interface CreateI18nOptions {
  initialLocale?: Language;
  resources?: LocaleResourceMap;
}

export async function createI18n(options: CreateI18nOptions = {}): Promise<I18nInstance> {
  const { initialLocale = 'en', resources = defaultLocaleResources } = options;
  const instance = i18next.createInstance();

  await instance.init({
    lng: initialLocale,
    fallbackLng: 'en',
    defaultNS: 'ui',
    ns: ['ui'],
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
    returnEmptyString: false,
    resources: {
      en: { ui: extractTranslationStrings(resources.en) },
      am: { ui: extractTranslationStrings(resources.am) },
      om: { ui: extractTranslationStrings(resources.om) },
      ti: { ui: extractTranslationStrings(resources.ti) },
    },
  });

  return instance;
}
