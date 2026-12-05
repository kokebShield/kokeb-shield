import type {
  AudioManifestItem,
  Language,
  PictureCard,
  PictureCardCategory,
  PictureOption,
} from '@safe-path/shared';
import audioManifestJson from '../audio-manifest.json' with { type: 'json' };
import pictureCardsJson from '../picture-cards.json' with { type: 'json' };
import pictureOptionsJson from '../picture-options.json' with { type: 'json' };

export const pictureOptions: PictureOption[] = pictureOptionsJson as PictureOption[];
export const pictureCards: PictureCard[] = pictureCardsJson as PictureCard[];
export const audioManifest: AudioManifestItem[] = audioManifestJson as AudioManifestItem[];

export interface LocalizedPictureOption {
  id: string;
  iconId: string;
  label: string;
  targetCardId: string;
  reviewStatus: 'draft' | 'reviewed';
  fallbackLanguage: Language | null;
}

export interface LocalizedPictureCard {
  id: string;
  category: PictureCardCategory;
  iconId: string;
  title: string;
  body: string;
  steps: string[];
  closing: string | null;
  audioFile: string | null;
  reviewStatus: 'draft' | 'reviewed';
  translationSource?: string | undefined;
  lengthTier: '1min' | '5min' | 'full';
  fallbackLanguage: Language | null;
}

function resolveLangString(
  map: Record<Language, string>,
  lang: Language,
  status: 'draft' | 'reviewed',
): { text: string; fallbackLanguage: Language | null } {
  if (lang === 'en') {
    return { text: map.en, fallbackLanguage: null };
  }
  const candidate = map[lang];
  if (!candidate || candidate.startsWith('[DRAFT') || status === 'draft') {
    // Provide draft indicator or English fallback cleanly
    return { text: candidate || map.en, fallbackLanguage: 'en' };
  }
  return { text: candidate, fallbackLanguage: null };
}

export function getLocalizedPictureOptions(lang: Language): {
  items: LocalizedPictureOption[];
  fallbackLanguage: Language | null;
} {
  let usedFallback: Language | null = null;
  const items = pictureOptions.map((opt) => {
    const targetCard = pictureCards.find((c) => c.id === opt.targetCardId);
    const status = targetCard?.reviewStatus[lang] ?? (lang === 'en' ? 'reviewed' : 'draft');
    const resolved = resolveLangString(opt.label, lang, status);
    if (resolved.fallbackLanguage) usedFallback = resolved.fallbackLanguage;
    return {
      id: opt.id,
      iconId: opt.iconId,
      label: resolved.text,
      targetCardId: opt.targetCardId,
      reviewStatus: status,
      fallbackLanguage: resolved.fallbackLanguage,
    };
  });
  return { items, fallbackLanguage: usedFallback };
}

export function localizePictureCard(card: PictureCard, lang: Language): LocalizedPictureCard {
  const status = card.reviewStatus[lang];
  const title = resolveLangString(card.title, lang, status);
  const body = resolveLangString(card.body, lang, status);
  const steps = (card.steps ?? []).map((s) => resolveLangString(s.text, lang, status).text);
  const closing = card.closing ? resolveLangString(card.closing, lang, status).text : null;
  const audioFile = card.audio?.[lang] ?? card.audio?.en ?? null;
  const translationSource = card.translationSource?.[lang];
  return {
    id: card.id,
    category: card.category,
    iconId: card.iconId,
    title: title.text,
    body: body.text,
    steps,
    closing,
    audioFile,
    reviewStatus: status,
    ...(translationSource ? { translationSource } : {}),
    lengthTier: card.lengthTier,
    fallbackLanguage: title.fallbackLanguage ?? body.fallbackLanguage,
  };
}

export function getLocalizedPictureCards(
  lang: Language,
  category?: PictureCardCategory,
): { items: LocalizedPictureCard[]; fallbackLanguage: Language | null } {
  const filtered = category ? pictureCards.filter((c) => c.category === category) : pictureCards;
  const items = filtered.map((card) => localizePictureCard(card, lang));
  const fallbackLanguage = items.some((c) => c.fallbackLanguage === 'en') ? 'en' : null;
  return { items, fallbackLanguage };
}

export function getLocalizedPictureCardById(
  id: string,
  lang: Language,
): LocalizedPictureCard | null {
  const found = pictureCards.find((c) => c.id === id);
  return found ? localizePictureCard(found, lang) : null;
}

export function getAudioManifestByLang(lang: Language): {
  items: AudioManifestItem[];
  fallbackLanguage: Language | null;
} {
  const direct = audioManifest.filter((a) => a.lang === lang);
  if (direct.length > 0) {
    return { items: direct, fallbackLanguage: null };
  }
  return {
    items: audioManifest.filter((a) => a.lang === 'en'),
    fallbackLanguage: 'en',
  };
}
