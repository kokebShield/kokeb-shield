import { describe, expect, it } from 'vitest';
import enUi from '../locales/en/ui.json' with { type: 'json' };
import { exportLocaleCsv, importLocaleCsv } from './csv.js';
import {
  createI18n,
  defaultLocaleResources,
  getTranslationStatus,
  isTranslationPending,
  type LocaleResourceMap,
} from './i18n.js';

describe('@safe-path/content i18n & CSV workflow', () => {
  it('loads English as reviewed with no pending notice', async () => {
    const i18n = await createI18n({ initialLocale: 'en' });
    expect(i18n.t('actions.exit')).toBe('Exit');
    expect(i18n.t('actions.talk_to_person')).toBe('Talk to a person');
    expect(i18n.t('badges.ai')).toBe('AI');
    expect(i18n.t('badges.draft_not_reviewed')).toBe('Draft, not reviewed');
    expect(isTranslationPending('en')).toBe(false);
    expect(getTranslationStatus('en').isPending).toBe(false);
  });

  it('falls back to English for draft locales and marks translation as pending', async () => {
    for (const locale of ['om', 'ti'] as const) {
      const i18n = await createI18n({ initialLocale: locale });
      expect(i18n.t('actions.exit')).toBe('Exit');
      expect(i18n.t('badges.translation_pending')).toBe('Translation pending, showing English');
      expect(isTranslationPending(locale)).toBe(true);
      expect(getTranslationStatus(locale)).toEqual({
        locale,
        status: 'draft',
        isPending: true,
        noticeKey: 'badges.translation_pending',
      });
    }
  });

  it('loads Amharic prototype strings without pending notice', async () => {
    const i18n = await createI18n({ initialLocale: 'am' });
    expect(isTranslationPending('am')).toBe(false);
    expect(i18n.t('actions.exit')).toBe('ውጣ');
  });

  it('does not show pending notice for a reviewed locale and falls back only for missing keys', async () => {
    const customResources: LocaleResourceMap = {
      ...defaultLocaleResources,
      am: {
        status: 'reviewed',
        TODO_REVIEW: false,
        reviewed_by: 'Test Reviewer',
        reviewed_at: '2026-12-04',
        actions: {
          exit: 'Reviewed Exit Label',
        },
      },
    };

    const i18n = await createI18n({ initialLocale: 'am', resources: customResources });
    expect(isTranslationPending('am', customResources)).toBe(false);
    expect(getTranslationStatus('am', customResources).isPending).toBe(false);
    expect(i18n.t('actions.exit')).toBe('Reviewed Exit Label');
    expect(i18n.t('actions.talk_to_person')).toBe('Talk to a person');
  });

  it('performs a lossless JSON -> CSV -> JSON round trip', () => {
    const csv = exportLocaleCsv(enUi, { targetLocale: enUi });
    const roundTripped = importLocaleCsv(csv);
    expect(roundTripped).toEqual(enUi);
  });

  it('preserves commas, quotes, newlines, and apostrophes in CSV round trip', () => {
    const sample = {
      status: 'reviewed',
      TODO_REVIEW: false,
      reviewed_by: 'Reviewer, Name',
      reviewed_at: '2026-12-04',
      notes: {
        complex: 'Line 1, with "quotes" and \'apostrophe\'\nLine 2',
      },
    };
    const csv = exportLocaleCsv(sample, { targetLocale: sample });
    const roundTripped = importLocaleCsv(csv);
    expect(roundTripped).toEqual(sample);
  });
});
