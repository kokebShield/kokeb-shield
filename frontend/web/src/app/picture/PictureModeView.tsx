import type { LocalizedPictureCard, LocalizedPictureOption } from '@safe-path/content';
import type { AudioManifestItem, Language } from '@safe-path/shared';
import { useEffect, useState } from 'react';
import { loadAudioManifest, loadPictureCard, loadPictureOptions } from '../../lib/pictureApi.js';
import { AudioPlayer, type AudioSegmentTrack } from '../components/AudioPlayer.js';
import { PictureIcon } from './PictureIcons.js';

function segmentLabel(segmentId: string): string {
  if (segmentId === 'title') return 'Title';
  if (segmentId === 'summary') return 'Summary';
  if (segmentId === 'closing') return 'Closing';
  if (segmentId.startsWith('step-')) return `Step ${segmentId.slice(5)}`;
  return 'Voice guide';
}

export function PictureCardDetail({
  card,
  audioItems,
  pictureMode,
  onBack,
  onOpenSupport,
}: {
  card: LocalizedPictureCard;
  audioItems: AudioManifestItem[];
  pictureMode: boolean;
  onBack: () => void;
  onOpenSupport: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
  }, [card.id]);

  const hasSteps = card.steps.length > 0;
  const activeStep = hasSteps ? card.steps[stepIdx] : null;
  const segments: AudioSegmentTrack[] = audioItems.map((m) => ({
    segmentId: m.segmentId ?? 'summary',
    label: segmentLabel(m.segmentId ?? 'summary'),
    src: `/api/v1/audio/${m.file}`,
    transcript: m.transcript,
    source: m.source ?? 'tts',
    reviewStatus: m.reviewStatus,
  }));
  const fallbackSrc = card.audioFile ? `/api/v1/audio/${card.audioFile}` : null;
  const primaryAudio = audioItems[0];
  const transcript = primaryAudio?.transcript ?? card.body;

  return (
    <article className={`sp-pic-card-view${pictureMode ? ' minimal' : ''}`} aria-label={card.title}>
      <div className="sp-pic-card-top">
        <button type="button" className="sp-outline-pill" onClick={onBack}>
          ← Back
        </button>
        {card.reviewStatus === 'draft' && <span className="badge warn">draft translation</span>}
      </div>

      <div className="sp-pic-hero-icon">
        <PictureIcon iconId={card.iconId} size={pictureMode ? 52 : 36} />
      </div>

      <h1 className={pictureMode ? 'sp-pic-title-lg' : ''}>{card.title}</h1>

      <p className={pictureMode ? 'sp-pic-body-lg' : 'notice'}>
        {pictureMode && activeStep ? activeStep : card.body}
      </p>

      {!pictureMode && card.steps.length > 0 && (
        <ol className="sp-report-list">
          {card.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}

      {(card.audioFile || segments.length > 0) && (
        <AudioPlayer
          src={fallbackSrc}
          transcript={transcript}
          reviewStatus={primaryAudio?.reviewStatus ?? card.reviewStatus}
          source={primaryAudio?.source ?? 'tts'}
          {...(segments.length > 0 ? { segments } : {})}
        />
      )}

      {card.closing && <p className="hint">{card.closing}</p>}

      <div className="sp-msg-actions">
        {hasSteps && stepIdx < card.steps.length - 1 && (
          <button
            type="button"
            className="sp-chat-send"
            onClick={() => setStepIdx((i) => Math.min(card.steps.length - 1, i + 1))}
          >
            Next step
          </button>
        )}
        <button type="button" className="sp-btn-sage" onClick={onOpenSupport}>
          Call 7711 / Support
        </button>
      </div>

      {card.reviewStatus === 'draft' && (
        <footer className="sp-pic-card-footer">
          Draft translation: not yet reviewed by a native speaker.
        </footer>
      )}
    </article>
  );
}

export function PictureModeView({
  language,
  pictureMode,
  onOpenSupport,
}: {
  language: Language;
  pictureMode: boolean;
  onOpenSupport: () => void;
}) {
  const [options, setOptions] = useState<LocalizedPictureOption[]>([]);
  const [manifest, setManifest] = useState<AudioManifestItem[]>([]);
  const [selectedCard, setSelectedCard] = useState<LocalizedPictureCard | null>(null);
  const [fallbackLang, setFallbackLang] = useState<Language | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([loadPictureOptions(language), loadAudioManifest(language)]).then(
      ([optRes, audioRes]) => {
        if (!active) return;
        setOptions(optRes.items.slice(0, 6));
        setFallbackLang(optRes.fallbackLanguage);
        setManifest(audioRes.items);
      },
    );
    return () => {
      active = false;
    };
  }, [language]);

  const openOption = async (targetCardId: string) => {
    const { card } = await loadPictureCard(targetCardId, language);
    if (card) setSelectedCard(card);
  };

  if (selectedCard) {
    const langItems = manifest.filter((m) => m.cardId === selectedCard.id && m.lang === language);
    const cardAudioItems =
      langItems.length > 0 ? langItems : manifest.filter((m) => m.cardId === selectedCard.id);
    return (
      <section className="sp-pic-wrap" aria-label="Picture card detail">
        <PictureCardDetail
          card={selectedCard}
          audioItems={cardAudioItems}
          pictureMode={pictureMode}
          onBack={() => setSelectedCard(null)}
          onOpenSupport={onOpenSupport}
        />
      </section>
    );
  }

  return (
    <section className="sp-pic-wrap" aria-label="Picture support options">
      <div className="sp-support-head">
        <div className="sp-chat-top">
          <h1>{pictureMode ? 'Tap what you need' : 'Guided support cards'}</h1>
          {fallbackLang && <span className="badge warn">translation needed</span>}
        </div>
        <p className="notice">
          {pictureMode
            ? 'Tap one picture for short voice and step-by-step guidance.'
            : 'Choose a topic to read or listen to step-by-step support cards.'}
        </p>
      </div>

      <div className="sp-pic-grid" role="list">
        {options.slice(0, 6).map((opt) => (
          <button
            key={opt.id}
            type="button"
            role="listitem"
            className="sp-pic-option"
            aria-label={opt.label}
            onClick={() => void openOption(opt.targetCardId)}
          >
            <span className="sp-pic-icon-badge">
              <PictureIcon iconId={opt.iconId} size={34} />
            </span>
            <span className="sp-pic-label">{opt.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
