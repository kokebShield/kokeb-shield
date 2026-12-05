import {
  getAudioManifestByLang,
  getLocalizedPictureCardById,
  getLocalizedPictureCards,
  getLocalizedPictureOptions,
  type LocalizedPictureCard,
  type LocalizedPictureOption,
} from '@safe-path/content';
import type { AudioManifestItem, Language } from '@safe-path/shared';

const MOCK_MODE = import.meta.env.VITE_MOCK_MODE === 'true';

export async function loadPictureOptions(
  lang: Language,
): Promise<{ items: LocalizedPictureOption[]; fallbackLanguage: Language | null }> {
  if (MOCK_MODE) {
    return getLocalizedPictureOptions(lang);
  }
  try {
    const res = await fetch(`/api/v1/picture-options?lang=${encodeURIComponent(lang)}`, {
      credentials: 'omit',
    });
    if (!res.ok) throw new Error('Network error');
    const data = (await res.json()) as {
      items: LocalizedPictureOption[];
      fallbackLanguage: Language | null;
    };
    return { items: data.items.slice(0, 6), fallbackLanguage: data.fallbackLanguage };
  } catch {
    const local = getLocalizedPictureOptions(lang);
    return { items: local.items.slice(0, 6), fallbackLanguage: local.fallbackLanguage };
  }
}

export async function loadPictureCard(
  id: string,
  lang: Language,
): Promise<{ card: LocalizedPictureCard | null; fallbackLanguage: Language | null }> {
  if (MOCK_MODE) {
    const card = getLocalizedPictureCardById(id, lang);
    return { card, fallbackLanguage: card?.fallbackLanguage ?? null };
  }
  try {
    const res = await fetch(
      `/api/v1/cards/${encodeURIComponent(id)}?lang=${encodeURIComponent(lang)}`,
      { credentials: 'omit' },
    );
    if (!res.ok) throw new Error('Network error');
    const data = (await res.json()) as {
      card: LocalizedPictureCard;
      fallbackLanguage: Language | null;
    };
    return { card: data.card, fallbackLanguage: data.fallbackLanguage };
  } catch {
    const card = getLocalizedPictureCardById(id, lang);
    return { card, fallbackLanguage: card?.fallbackLanguage ?? null };
  }
}

export async function loadAllPictureCards(
  lang: Language,
): Promise<{ items: LocalizedPictureCard[]; fallbackLanguage: Language | null }> {
  if (MOCK_MODE) {
    return getLocalizedPictureCards(lang);
  }
  try {
    const res = await fetch(`/api/v1/cards?lang=${encodeURIComponent(lang)}`, {
      credentials: 'omit',
    });
    if (!res.ok) throw new Error('Network error');
    return (await res.json()) as {
      items: LocalizedPictureCard[];
      fallbackLanguage: Language | null;
    };
  } catch {
    return getLocalizedPictureCards(lang);
  }
}

export async function loadAudioManifest(
  lang: Language,
): Promise<{ items: AudioManifestItem[]; fallbackLanguage: Language | null }> {
  if (MOCK_MODE) {
    return getAudioManifestByLang(lang);
  }
  try {
    const res = await fetch(`/api/v1/audio/manifest?lang=${encodeURIComponent(lang)}`, {
      credentials: 'omit',
    });
    if (!res.ok) throw new Error('Network error');
    return (await res.json()) as {
      items: AudioManifestItem[];
      fallbackLanguage: Language | null;
    };
  } catch {
    return getAudioManifestByLang(lang);
  }
}
