import { AI_CARD_BY_ID, type AiCatalogCard } from '@safe-path/content';
import { analyzeMessage } from '@safe-path/nlp';
import { API_BASE_PATH, API_ROUTES, type Category, type Language } from '@safe-path/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SavedChatMessage } from '../../lib/crypto/survivorHistoryStore.js';
import { getLocaleUi, tUi } from '../../lib/i18n.js';
import { createAsrProvider } from '../../lib/voice/asr.js';
import { createTtsProvider } from '../../lib/voice/tts.js';
import {
  detectTimezoneLocation,
  ETHIOPIA_SUPPORT_RESOURCES,
  findNearestSupportResource,
  type EthiopiaSupportResource,
  type GeoCoords,
} from '../data/ethiopiaSupport.js';
import { CardIcon } from './CardIcon.js';
import {
  findMatchingSupportCard,
  getCardLocalizedContent,
  SUPPORT_WELCOME_CARDS,
  WELCOME_MESSAGE,
  type SupportCardNavTarget,
  type SupportWelcomeCard,
} from './cards.js';

export type TimingStatus = 'within72' | 'past72' | null;

type ChatAction = 'care' | 'support' | 'more' | 'confirm_report' | 'decline_report';

type StructuredReport = {
  date: string;
  timing: string;
  location: string;
  concernSummary: string;
  supportNeeded: string;
  recommendedContacts: Array<{ id: string; name: string; phone?: string; city: string }>;
  plainText: string;
};

interface BackendAiResponse {
  mode: 'disabled' | 'rules' | 'llm';
  message: string;
  status: 'ok' | 'unavailable';
  source: 'llm' | 'rules' | 'fallback';
  ai_label: 'AI';
  talk_to_person: true;
  category: Category;
  intent:
    | 'triage'
    | 'barrier'
    | 'time_box'
    | 'script'
    | 'glossary'
    | 'reporting_path'
    | 'time_window'
    | 'off_topic'
    | 'danger';
  support_card_id?: SupportWelcomeCard['id'];
  understood: string;
  open_clock: boolean;
  show_picture_cards: boolean;
  danger: boolean;
  confidence: number;
  content_ids: string[];
  routing_mode: 'proceed' | 'confirm' | 'picture_cards';
}

type ChatMessage = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  aiBadge?: string;
  cards?: AiCatalogCard[];
  nextSteps?: string[];
  navTarget?: SupportCardNavTarget;
  navLabel?: string;
  secondaryNavTarget?: SupportCardNavTarget;
  secondaryNavLabel?: string;
  showPictureCards?: boolean;
  openClock?: boolean;
  suggestedCenters?: EthiopiaSupportResource[];
  actions?: ChatAction[];
  report?: StructuredReport;
};

const ETHIOPIAN_CITIES = [
  { name: 'Addis Ababa', lat: 9.03, lon: 38.74 },
  { name: 'Adama', lat: 8.54, lon: 39.27 },
  { name: 'Hawassa', lat: 7.05, lon: 38.48 },
  { name: 'Bahir Dar', lat: 11.59, lon: 37.39 },
  { name: 'Mekelle', lat: 13.5, lon: 39.47 },
  { name: 'Dire Dawa', lat: 9.6, lon: 41.85 },
  { name: 'Gondar', lat: 12.6, lon: 37.47 },
  { name: 'Jimma', lat: 7.67, lon: 36.83 },
];

const ETHIOPIAN_PLACES = [
  'addis ababa',
  'addis',
  'bole',
  'piassa',
  'adama',
  'hawassa',
  'bahir dar',
  'mekelle',
  'dire dawa',
  'gondar',
  'jimma',
  'durame',
  'oromia',
  'amhara',
  'sidama',
  'tigray',
  'አዲስ አበባ',
  'አዳማ',
  'ሀዋሳ',
  'ባህር ዳር',
  'መቐለ',
];

function nearestEthiopianCity(lat: number, lon: number): string {
  let closest = ETHIOPIAN_CITIES[0]!;
  let minDist = Infinity;
  for (const city of ETHIOPIAN_CITIES) {
    const d = Math.hypot(lat - city.lat, lon - city.lon);
    if (d < minDist) {
      minDist = d;
      closest = city;
    }
  }
  return `${closest.name}, Ethiopia`;
}
function detectPlaceInText(text: string): string | null {
  const lower = text.toLowerCase();
  for (const place of ETHIOPIAN_PLACES) {
    if (lower.includes(place)) {
      return place
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
  }
  return null;
}

function resolveCatalogCards(ids: string[]): AiCatalogCard[] {
  const seen = new Set<string>();
  const cards: AiCatalogCard[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const card = AI_CARD_BY_ID.get(id);
    if (card) {
      seen.add(id);
      cards.push(card);
    }
  }
  return cards;
}

const AMHARIC_CENTER_LABELS: Record<string, { name: string; city: string }> = {
  'ewla-7711': { name: 'የEWLA ነጻ የእርዳታ መስመር (7711)', city: 'አዲስ አበባ እና በመላው ኢትዮጵያ' },
  'mowsa-helpline': {
    name: 'የሴቶች እና ማህበራዊ ጉዳይ ሚኒስቴር የእርዳታ መስመር',
    city: 'አዲስ አበባ እና የክልል ቢሮዎች',
  },
  'gandhi-osc': { name: 'ጋንዲ መታሰቢያ ሆስፒታል One-Stop ማዕከል', city: 'አዲስ አበባ' },
  'awsad-shelter': {
    name: 'AWSAD (የሴቶች መጠለያ እና ልማት ማህበር)',
    city: 'አዲስ አበባ፣ አዳማ፣ ሀዋሳ እና ክልሎች',
  },
  'st-paul-osc': { name: 'ቅዱስ ጳውሎስ ሆስፒታል One-Stop ማዕከል', city: 'አዲስ አበባ' },
  'black-lion-osc': { name: 'ጥቁር አንበሳ ሆስፒታል One-Stop ማዕከል', city: 'አዲስ አበባ' },
  'jimma-osc': { name: 'ጅማ ዩኒቨርሲቲ ሆስፒታል One-Stop ማዕከል', city: 'ጅማ' },
  'hawassa-osc': { name: 'ሀዋሳ ዩኒቨርሲቲ ሆስፒታል One-Stop ማዕከል', city: 'ሀዋሳ' },
};

function pickSuggestedCenters(category: Category, danger: boolean): EthiopiaSupportResource[] {
  if (danger || category === 'physical' || category === 'child_safety') {
    return ETHIOPIA_SUPPORT_RESOURCES.filter((r) =>
      ['ewla-7711', 'awsad-shelter', 'gandhi-osc', 'mowsa-helpline'].includes(r.id),
    );
  }
  if (category === 'sexual') {
    return ETHIOPIA_SUPPORT_RESOURCES.filter((r) =>
      ['gandhi-osc', 'menelik-osc', 'ewla-7711', 'awsad-shelter'].includes(r.id),
    );
  }
  if (category === 'tech_facilitated') {
    return ETHIOPIA_SUPPORT_RESOURCES.filter((r) =>
      ['ewla-7711', 'setaweet', 'mowsa-helpline'].includes(r.id),
    );
  }
  return ETHIOPIA_SUPPORT_RESOURCES.filter((r) =>
    ['ewla-7711', 'mowsa-helpline', 'gandhi-osc', 'awsad-shelter'].includes(r.id),
  );
}

function buildStructuredReport(
  userHistory: string[],
  language: Language,
  timingStatus: TimingStatus,
  detectedLocation: string,
  coords: GeoCoords | null,
): StructuredReport {
  const combined = userHistory.join(' | ');
  const analysis = analyzeMessage(combined || 'Support request', { languageHint: language });
  const textPlace = detectPlaceInText(combined);
  const finalLocation = textPlace ? `${textPlace}, Ethiopia` : detectedLocation;

  const timing =
    timingStatus === 'within72'
      ? 'Within 72 hours (urgent medical window)'
      : timingStatus === 'past72'
        ? 'More than 72 hours ago'
        : 'Timing not specified';

  const needs: string[] = [];
  if (
    timingStatus === 'within72' ||
    analysis.category === 'sexual' ||
    /medical|clinic|hospital|hurt|pain/.test(combined.toLowerCase())
  ) {
    needs.push('Confidential Medical Care (One-Stop Center)');
  }
  if (
    /home|unsafe|leave|stay|shelter|run|hit|threat/.test(combined.toLowerCase()) ||
    analysis.danger
  ) {
    needs.push('Safe House / Emergency Shelter (AWSAD / OPRIFS)');
  }
  if (/legal|police|court|rights|divorce|marry|forced/.test(combined.toLowerCase())) {
    needs.push('Free Legal Aid (EWLA 7711)');
  }
  if (needs.length === 0) {
    needs.push('Confidential Counseling, Medical Check, and Safe Referral');
  }

  const nearestCenter = findNearestSupportResource({
    coords: textPlace ? null : coords,
    locationText: finalLocation,
  });
  const nearestCallable = findNearestSupportResource({
    coords: textPlace ? null : coords,
    locationText: finalLocation,
    requirePhone: true,
  });
  const matchedPlaces = Array.from(
    new Map(
      [
        nearestCenter.resource,
        nearestCallable.resource,
        ...ETHIOPIA_SUPPORT_RESOURCES.filter(
          (item) =>
            item.id === 'ewla-7711' || item.id === 'awsad-shelter' || item.id === 'oprifs-girls',
        ),
      ].map((r) => [r.id, r]),
    ).values(),
  ).slice(0, 4);

  const recommendedContacts = matchedPlaces.map((m) => ({
    id: m.id,
    name: m.name,
    city: m.city,
    ...(m.phone ? { phone: m.phone } : {}),
  }));

  const date = new Date().toISOString().slice(0, 10);
  const concernSummary = analysis.redactedText || 'Requesting confidential support and guidance.';

  const plainText = [
    'CONFIDENTIAL SUPPORT REQUEST (ETHIOPIA)',
    `Date: ${date}`,
    `Timing: ${timing}`,
    `Location: ${finalLocation}`,
    `Summary: ${concernSummary}`,
    `Support Requested: ${needs.join(', ')}`,
    'Recommended Local Centers:',
    ...recommendedContacts.map((c) => `- ${c.name}${c.phone ? ` (${c.phone})` : ''} — ${c.city}`),
  ].join('\n');

  return {
    date,
    timing,
    location: finalLocation,
    concernSummary,
    supportNeeded: needs.join(', '),
    recommendedContacts,
    plainText,
  };
}

export function HelperPage({
  language,
  timingStatus,
  onNavigate,
  onTalkToPerson,
  onTalkToProfessional,
  onOpenUssd,
  onOpenCare,
  onOpenMore,
  onPreparePassport,
  savedMessages,
  savedUserHistory,
  historyHydratedVersion = 0,
  historyApproved = true,
  onToggleHistoryApproval,
  onHistoryChange,
}: {
  language: Language;
  timingStatus: TimingStatus;
  onNavigate?: (target: SupportCardNavTarget) => void;
  onTalkToPerson: () => void;
  onTalkToProfessional: () => void;
  onOpenUssd: () => void;
  onOpenCare: () => void;
  onOpenMore: () => void;
  onPreparePassport?: (summaryText: string, serviceId?: string) => void;
  savedMessages?: SavedChatMessage[];
  savedUserHistory?: string[];
  historyHydratedVersion?: number;
  historyApproved?: boolean;
  onToggleHistoryApproval?: (approved: boolean) => void;
  onHistoryChange?: (messages: SavedChatMessage[], userHistory: string[]) => void;
}) {
  const [input, setInput] = useState('');
  const [userHistory, setUserHistory] = useState<string[]>(() => savedUserHistory ?? []);
  const [reportOffered, setReportOffered] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [detectedCoords, setDetectedCoords] = useState<GeoCoords | null>(null);
  const [detectedLocation, setDetectedLocation] = useState<string>(detectTimezoneLocation);
  const [showCardsGrid, setShowCardsGrid] = useState(true);
  const isAm = language === 'am';
  const enUi = useMemo(() => getLocaleUi(language), [language]);
  const [sessionId] = useState(() => `web-${crypto.randomUUID()}`);

  // Voice Input (ASR) & Voice Output (TTS) behind provider abstractions
  const asr = useMemo(() => createAsrProvider(), []);
  const tts = useMemo(() => createTtsProvider(), []);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const voiceDraftRef = useRef('');

  useEffect(() => {
    return () => {
      asr.stop();
      tts.stop();
    };
  }, [asr, tts]);

  const navigateTarget = (target: SupportCardNavTarget) => {
    if (onNavigate) {
      onNavigate(target);
      return;
    }
    if (target === 'care') onOpenCare();
    else if (target === 'directory') onTalkToPerson();
    else onOpenMore();
  };

  // Explicit-consent-only location helper (never called silently on mount)
  const requestCityWithConsent = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        const city = nearestEthiopianCity(pos.coords.latitude, pos.coords.longitude);
        setDetectedCoords(coords);
        setDetectedLocation(city);
        setMessages((prev) =>
          prev.map((m) => (m.report ? { ...m, report: { ...m.report, location: city } } : m)),
        );
      },
      () => {
        // Keep timezone / default Ethiopia location silently if denied
      },
      { timeout: 4000, maximumAge: 600000 },
    );
  };

  const nearestOneStop = findNearestSupportResource({
    coords: detectedCoords,
    locationText: detectedLocation,
    category: 'one_stop_center',
  });
  const nearestCallable = findNearestSupportResource({
    coords: detectedCoords,
    locationText: detectedLocation,
    requirePhone: true,
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    savedMessages && savedMessages.length > 0
      ? savedMessages.map((m) => ({ ...m }))
      : [
          {
            id: 'welcome',
            role: 'assistant',
            aiBadge: enUi.helper.safety_notice,
            text: WELCOME_MESSAGE,
          },
        ],
  );
  const lastHydratedVersionRef = useRef(historyHydratedVersion);

  useEffect(() => {
    if (historyHydratedVersion === lastHydratedVersionRef.current) return;
    lastHydratedVersionRef.current = historyHydratedVersion;
    if (savedMessages && savedMessages.length > 0) {
      setMessages(savedMessages.map((m) => ({ ...m })));
    }
    if (savedUserHistory) {
      setUserHistory(savedUserHistory);
    }
  }, [historyHydratedVersion, savedMessages, savedUserHistory]);

  useEffect(() => {
    if (!onHistoryChange) return;
    const hasInteraction = messages.some((m) => m.id !== 'welcome') || userHistory.length > 0;
    if (!hasInteraction) return;
    const serializable: SavedChatMessage[] = messages.map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      ...(m.aiBadge ? { aiBadge: m.aiBadge } : {}),
      ...(m.nextSteps ? { nextSteps: m.nextSteps } : {}),
      ...(m.showPictureCards !== undefined ? { showPictureCards: m.showPictureCards } : {}),
      ...(m.openClock !== undefined ? { openClock: m.openClock } : {}),
      ...(m.report ? { report: m.report } : {}),
    }));
    onHistoryChange(serializable, userHistory);
  }, [messages, userHistory, onHistoryChange]);

  useEffect(() => {
    const nearestLabel = `${nearestOneStop.resource.name} (${nearestOneStop.cityLabel})`;
    if (timingStatus === 'within72') {
      setMessages((prev) => {
        if (prev.some((m) => m.id === 'timing-72h')) return prev;
        return [
          ...prev,
          {
            id: 'timing-72h',
            role: 'assistant',
            text:
              language === 'am'
                ? `በ72 ሰዓት ውስጥ ስለሆነ በአቅራቢያዎ ባለው የአንድ መስኮት ማዕከል (${nearestOneStop.resource.nameAm}) ወይም በሌሎች የኢትዮጵያ ማዕከላት ነፃ እና ሚስጥራዊ ህክምና ማግኘት ይችላሉ።`
                : `Since it has been within 72 hours, free confidential care is available at your nearest center — ${nearestLabel} — as well as One-Stop Centers across Ethiopia. Would you like to talk here first or check the 72h care guide?`,
            actions: ['care', 'support'],
          },
        ];
      });
    } else if (timingStatus === 'past72') {
      setMessages((prev) => {
        if (prev.some((m) => m.id === 'timing-past72')) return prev;
        return [
          ...prev,
          {
            id: 'timing-past72',
            role: 'assistant',
            text: 'Medical, emotional, and legal support are still available after 72 hours through One-Stop Centers, EWLA (7711), and shelters.',
            actions: ['support'],
          },
        ];
      });
    }
  }, [
    language,
    nearestOneStop.cityLabel,
    nearestOneStop.resource.name,
    nearestOneStop.resource.nameAm,
    timingStatus,
  ]);

  const handleCardSelect = (card: SupportWelcomeCard) => {
    const localizedTitle = tUi(language, card.titleKey, card.title);
    const body = getCardLocalizedContent(card, language);
    const userMsg: ChatMessage = {
      id: `u-card-${Date.now()}`,
      role: 'user',
      text: localizedTitle,
    };
    const replyMsg: ChatMessage = {
      id: `a-card-${Date.now() + 1}`,
      role: 'assistant',
      aiBadge: language === 'am' ? 'Safe Path መመሪያ' : 'Safe Path Guide',
      text: body.responseParagraphs.join('\n\n'),
      nextSteps: body.nextSteps,
      ...(card.navTarget ? { navTarget: card.navTarget, navLabel: body.navLabel ?? 'Open' } : {}),
      ...(card.secondaryNavTarget
        ? {
            secondaryNavTarget: card.secondaryNavTarget,
            secondaryNavLabel: body.secondaryNavLabel ?? 'Open',
          }
        : {}),
      actions: card.id === 'feel_safe' ? ['support'] : [],
    };
    setMessages((prev) => [...prev, userMsg, replyMsg]);
  };

  const appendReportCard = (history: string[]) => {
    const report = buildStructuredReport(
      history,
      language,
      timingStatus,
      detectedLocation,
      detectedCoords,
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `a-report-${Date.now()}`,
        role: 'assistant',
        text: 'I have prepared a structured summary below. It stays on your device unless you choose to copy, download, or share it.',
        report,
        actions: ['support'],
      },
    ]);
  };

  const handleConfirmReport = () => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: 'Yes, please prepare a report',
    };
    setMessages((prev) => [...prev, userMsg]);
    appendReportCard(userHistory);
  };

  const handleDeclineReport = () => {
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        text: 'Not right now, let us keep talking',
      },
      {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: 'Of course, there is no rush at all. Take your time—you can tap any card or tell me what would help right now.',
        showPictureCards: true,
      },
    ]);
  };

  const showPictureCardsFallback = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              text: 'That is completely okay—please tap any picture card below whenever it feels right, or talk with a person anytime.',
              showPictureCards: true,
              cards: [],
            }
          : m,
      ),
    );
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const nextHistory = [...userHistory, trimmed];
    setUserHistory(nextHistory);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const analysis = analyzeMessage(trimmed, { languageHint: language });
    const lower = trimmed.toLowerCase();

    if (
      /report|document|prepare|message to send|ሪፖርት/.test(lower) ||
      (reportOffered && /^(yes|yeah|yep|ok|okay|sure|please|አዎ|እሺ)\b/i.test(lower))
    ) {
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      appendReportCard(nextHistory);
      return;
    }

    if (reportOffered && /^(no|not now|later|skip|አይ)\b/i.test(lower)) {
      setInput('');
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          text: 'Of course, there is no rush at all. You can tap any topic or talk to a person whenever you wish.',
          showPictureCards: true,
        },
      ]);
      return;
    }

    const replyId = `a-${Date.now() + 1}`;

    // Danger triggers fixed emergency card + hotline numbers immediately (never from AI).
    if (analysis.danger) {
      const emergencyCards = resolveCatalogCards([
        'emergency-helpline-card',
        'plan-step-safe-space-01',
      ]);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: replyId,
          role: 'assistant',
          aiBadge:
            language === 'am'
              ? 'AI · አስቸኳይ ደህንነት (እርዳታ መስመር ቅድሚያ)'
              : 'AI · Immediate Safety (Helplines First)',
          text:
            language === 'am'
              ? 'አሁን ውይይቱን መቀጠል ለእርስዎ ደህና ነው? ደህንነትዎ ቅድሚያ ይሰጠዋል—የአስቸኳይ ደህንነት ካርድ እና ሚስጥራዊ የእርዳታ መስመሮች ከታች አሉ፤ በማንኛውም ጊዜ Esc መጫን ይችላሉ።'
              : 'Is it safe for you to continue chatting right now? Your safety comes first—the emergency card and confidential helplines are below, and you can press Esc anytime.',
          cards: emergencyCards,
          suggestedCenters: pickSuggestedCenters(analysis.category, true),
          actions: ['confirm_report', 'decline_report', 'support'],
        },
      ]);
      setReportOffered(true);
      setInput('');
      return;
    }

    const isAmharicQuery = language === 'am' || /[\u1200-\u137F]/.test(trimmed);
    const replyLang = isAmharicQuery ? 'am' : language;
    const initialCards = resolveCatalogCards(analysis.content_ids);
    const initialMatchedCard = findMatchingSupportCard(trimmed, analysis.content_ids);
    const initialCardBody = initialMatchedCard
      ? getCardLocalizedContent(initialMatchedCard, replyLang)
      : undefined;
    const isUnknown = analysis.category === 'unknown' && !initialMatchedCard;

    const amharicOffTopicMsg =
      'ስለጻፉልኝ አመሰግናለሁ። እኔ የSafe Path ድጋፍ መመሪያ ነኝ—ስለ አስቸኳይ ደህንነት፣ የ72 ሰዓት የህክምና እንክብካቤ፣ የስልክ ደህንነት፣ መብቶችዎ እና በኢትዮጵያ ስላሉ የድጋፍ ማዕከላት (7711) መረጃ እሰጣለሁ። ከታች ካሉት ካርዶች አንዱን መምረጥ ይችላሉ።';
    const englishOffTopicMsg =
      'Thank you for reaching out. I am the Safe Path support guide—I can help with immediate safety, 72-hour medical care, digital safety, your rights, or finding Ethiopian support centers and helplines (7711). Please tap a topic card below if you would like to explore any of these.';

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: replyId,
        role: 'assistant',
        aiBadge: isAmharicQuery ? 'AI · ወደ ካርዶች በመምራት ላይ' : 'AI · Routing to cards',
        text: initialCardBody
          ? initialCardBody.responseParagraphs.join('\n\n')
          : isUnknown
            ? isAmharicQuery
              ? amharicOffTopicMsg
              : englishOffTopicMsg
            : isAmharicQuery
              ? 'ስለዚህ ጉዳይ በትክክል እንደተረዳሁት እርግጠኛ ነኝ? ከታች ያሉትን አማራጮች ይመልከቱ።'
              : `It sounds like this relates to ${analysis.category.replace('_', ' ')}—did I understand that right?`,
        ...(initialCardBody ? { nextSteps: initialCardBody.nextSteps } : {}),
        ...(initialMatchedCard?.navTarget && initialCardBody
          ? {
              navTarget: initialMatchedCard.navTarget,
              navLabel: initialCardBody.navLabel ?? 'Open',
            }
          : {}),
        ...(initialMatchedCard?.secondaryNavTarget && initialCardBody
          ? {
              secondaryNavTarget: initialMatchedCard.secondaryNavTarget,
              secondaryNavLabel: initialCardBody.secondaryNavLabel ?? 'Open',
            }
          : {}),
        cards: isUnknown ? [] : initialCards,
        showPictureCards: isUnknown,
        ...(isUnknown ? {} : { suggestedCenters: pickSuggestedCenters(analysis.category, false) }),
        actions: isUnknown ? [] : ['confirm_report', 'decline_report', 'support'],
      },
    ]);
    if (!isUnknown) setReportOffered(true);
    setInput('');

    try {
      const res = await fetch(`${API_BASE_PATH}${API_ROUTES.AI_CLASSIFY}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          scrubbed_text: analysis.redactedText,
          smart_assist_enabled: true,
          user_previewed_scrubbed: true,
          rules_confidence: analysis.confidence,
          language_hint: replyLang,
          session_id: sessionId,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as BackendAiResponse;

      if (data.danger) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === replyId
              ? {
                  ...m,
                  aiBadge: isAmharicQuery
                    ? 'AI · አስቸኳይ ደህንነት (እርዳታ መስመር ቅድሚያ)'
                    : 'AI · Immediate Safety (Helplines First)',
                  text: data.understood,
                  cards: resolveCatalogCards(['emergency-helpline-card', ...data.content_ids]),
                  showPictureCards: false,
                  openClock: data.open_clock,
                  suggestedCenters: pickSuggestedCenters(data.category, true),
                  actions: ['confirm_report', 'decline_report', 'support'],
                }
              : m,
          ),
        );
        setReportOffered(true);
        return;
      }

      const selectedCards = resolveCatalogCards(data.content_ids);
      const matchedCard =
        (data.support_card_id
          ? SUPPORT_WELCOME_CARDS.find((c) => c.id === data.support_card_id)
          : undefined) ??
        findMatchingSupportCard(
          trimmed,
          data.content_ids,
          data.intent === 'off_topic' ? undefined : data.category,
        );
      const matchedBody = matchedCard ? getCardLocalizedContent(matchedCard, replyLang) : undefined;
      const isOffTopic = data.intent === 'off_topic' && selectedCards.length === 0 && !matchedCard;
      const isGuideOverview = matchedCard?.id === 'how_it_works';
      const updatedActions: ChatAction[] = isOffTopic
        ? []
        : isGuideOverview
          ? ['support']
          : ['confirm_report', 'decline_report', 'support'];
      if (!isOffTopic && data.category === 'sexual') updatedActions.push('care');
      if (!isOffTopic && data.category === 'tech_facilitated') updatedActions.push('more');
      if (!isOffTopic && !isGuideOverview) setReportOffered(true);

      const combinedText = isOffTopic
        ? isAmharicQuery
          ? amharicOffTopicMsg
          : englishOffTopicMsg
        : matchedBody
          ? `${data.understood}\n\n${matchedBody.responseParagraphs.join('\n\n')}`
          : data.understood;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId
            ? {
                ...m,
                aiBadge: data.mode === 'llm' ? 'AI · Routed' : 'AI · On-device rules',
                text: combinedText,
                ...(matchedBody ? { nextSteps: matchedBody.nextSteps } : {}),
                ...(matchedCard?.navTarget && matchedBody
                  ? { navTarget: matchedCard.navTarget, navLabel: matchedBody.navLabel ?? 'Open' }
                  : {}),
                ...(matchedCard?.secondaryNavTarget && matchedBody
                  ? {
                      secondaryNavTarget: matchedCard.secondaryNavTarget,
                      secondaryNavLabel: matchedBody.secondaryNavLabel ?? 'Open',
                    }
                  : {}),
                cards: matchedCard ? [] : selectedCards,
                showPictureCards: (data.show_picture_cards && !matchedCard) || isOffTopic,
                openClock: data.open_clock,
                suggestedCenters:
                  isOffTopic || isGuideOverview ? [] : pickSuggestedCenters(data.category, false),
                actions: updatedActions,
              }
            : m,
        ),
      );
    } catch {
      // Offline / backend unavailable: keep the on-device fallback response.
    }
  };

  // Voice Input handlers (intentional start/stop, editable preview before sending)
  const startVoiceRecording = () => {
    setVoiceError(null);
    voiceDraftRef.current = '';
    setVoiceDraft('');
    setIsRecording(true);
    asr.start(language, {
      onResult: ({ transcript }) => {
        voiceDraftRef.current = transcript;
        setVoiceDraft(transcript);
      },
      onError: (message) => {
        setVoiceError(message);
        setIsRecording(false);
      },
      onEnd: () => {
        setIsRecording(false);
      },
    });
  };

  const stopVoiceRecording = () => {
    asr.stop();
    setIsRecording(false);
  };

  const confirmVoiceDraft = () => {
    const text = (voiceDraft ?? '').trim();
    setVoiceDraft(null);
    setVoiceError(null);
    if (text) {
      void sendMessage(text);
    }
  };

  const cancelVoiceDraft = () => {
    asr.stop();
    setIsRecording(false);
    setVoiceDraft(null);
    setVoiceError(null);
  };

  // Voice Output handlers (explicit user trigger only; never auto-plays)
  const playMessageAudio = (msg: ChatMessage) => {
    setVoiceError(null);
    setSpeakingMsgId(msg.id);
    setIsPaused(false);
    tts.speak(msg.text, language, {
      onEnd: () => {
        setSpeakingMsgId(null);
        setIsPaused(false);
      },
      onError: (errMsg) => {
        setVoiceError(errMsg);
        setSpeakingMsgId(null);
        setIsPaused(false);
      },
    });
  };

  const togglePauseAudio = () => {
    if (isPaused) {
      tts.resume();
      setIsPaused(false);
    } else {
      tts.pause();
      setIsPaused(true);
    }
  };

  const stopMessageAudio = () => {
    tts.stop();
    setSpeakingMsgId(null);
    setIsPaused(false);
  };

  const copyReport = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const downloadReport = (report: StructuredReport) => {
    const blob = new Blob([report.plainText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `support-report-${report.date}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="sp-chat-grid" aria-label="Help chat">
      <aside className="sp-chat-aside">
        <span className="sp-chat-privacy">{enUi.helper.safety_notice}</span>

        <button type="button" className="sp-professional-entry" onClick={onTalkToProfessional}>
          <span className="sp-online-dot" aria-hidden="true" />
          <span>
            <strong>{isAm ? 'ከእውነተኛ ባለሙያ ጋር ይነጋገሩ' : 'Talk to real professionals'}</strong>
            <small>{isAm ? 'ንቁ ፈቃደኛ ባለሙያዎች አሉ' : 'Active volunteers are available now'}</small>
          </span>
          <span aria-hidden="true">→</span>
        </button>

        <div className="sp-aside-hero">
          <h2>
            {language === 'am'
              ? timingStatus === 'within72'
                ? 'በ72 ሰዓት ውስጥ'
                : 'እንክብካቤ እና መመሪያ'
              : timingStatus === 'within72'
                ? 'Within 72 hours'
                : 'Care & Guidance'}
          </h2>
          <p>
            {language === 'am'
              ? 'በኢትዮጵያ One-Stop ማዕከላት ነጻ እና ሚስጥራዊ የህክምና እንክብካቤ ይገኛል።'
              : 'Free confidential medical care is available at Ethiopian One-Stop Centers.'}
          </p>
          <button type="button" className="sp-aside-hero-btn" onClick={onOpenCare}>
            {language === 'am' ? 'የ72 ሰዓት እንክብካቤ ክፈት' : 'Open 72h Care'}
          </button>
        </div>

        <div className="sp-aside-card" aria-label="Nearest support center">
          <div className="sp-aside-nearest-row">
            <p className="sp-aside-eyebrow">
              {isAm
                ? `በአቅራቢያዎ ያለ ማዕከል · ${nearestOneStop.cityLabel}`
                : `NEAREST TO YOU · ${nearestOneStop.cityLabel.toUpperCase()}`}
            </p>
            <span className="sp-nearest-pill">{isAm ? 'በጣም ቅርብ' : 'Nearest'}</span>
          </div>
          <h3 className="sp-aside-center-name">
            {isAm ? nearestOneStop.resource.nameAm : nearestOneStop.resource.name}
          </h3>
          <p className="sp-aside-desc">
            {nearestOneStop.distanceKm !== null
              ? isAm
                ? `ከአካባቢዎ (~${nearestOneStop.distanceKm} ኪ.ሜ) በጣም ቅርብ የሆነ ማዕከል።`
                : `Suggested as the nearest One-Stop Center to your location (~${nearestOneStop.distanceKm} km).`
              : isAm
                ? `${nearestOneStop.cityLabel} አካባቢ በጣም ቅርብ የሆነ ማዕከል።`
                : `Suggested as your nearest center in ${nearestOneStop.cityLabel}.`}
          </p>
          {nearestCallable.resource.phone && (
            <>
              {nearestCallable.resource.id !== nearestOneStop.resource.id && (
                <p className="sp-aside-desc">
                  <strong>{isAm ? 'የቅርብ የስልክ መስመር፡' : 'Nearest call line:'}</strong>{' '}
                  {isAm ? nearestCallable.resource.nameAm : nearestCallable.resource.name}
                </p>
              )}
              <a
                className="sp-aside-call"
                href={`tel:${nearestCallable.resource.phone.replace(/\s+/g, '')}`}
              >
                {isAm
                  ? `ይደውሉ ${nearestCallable.resource.phone}`
                  : `Call ${nearestCallable.resource.phone}`}
              </a>
            </>
          )}
        </div>

        <div className="sp-aside-card">
          <p className="sp-aside-eyebrow">
            {language === 'am' ? 'ብሔራዊ የእርዳታ መስመር' : 'NATIONAL HELPLINE'}
          </p>
          <p className="sp-helpline-num">7711</p>
          <p className="sp-aside-desc">
            {language === 'am'
              ? 'ነጻ የህግ ምክር፣ የአስቸኳይ ጊዜ የምክር አገልግሎት እና ሪፈራል።'
              : 'Free legal advice, crisis counseling, and referral.'}
          </p>
          <a className="sp-aside-call" href="tel:7711">
            {language === 'am' ? '7711 ይደውሉ' : 'Call 7711'}
          </a>
        </div>
      </aside>

      <div className="sp-chat-card">
        <div>
          <div className="sp-chat-top">
            <h1>{enUi.helper.title}</h1>
            <div className="sp-msg-actions" style={{ margin: 0 }}>
              {onToggleHistoryApproval && (
                <label
                  className="sp-chip-btn"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={historyApproved}
                    onChange={(e) => onToggleHistoryApproval(e.target.checked)}
                  />
                  <span>{isAm ? 'ታሪክን በመሳሪያ ላይ አስቀምጥ' : 'Save approved chat (encrypted)'}</span>
                </label>
              )}
              <button
                type="button"
                className="sp-chip-btn"
                onClick={() => setShowCardsGrid((v) => !v)}
              >
                {language === 'am'
                  ? showCardsGrid
                    ? 'የድጋፍ ካርዶችን ደብቅ'
                    : '8ቱን የድጋፍ ካርዶች አሳይ'
                  : showCardsGrid
                    ? 'Hide support cards'
                    : 'Show 8 support cards'}
              </button>
            </div>
          </div>

          {showCardsGrid && (
            <div className="sp-welcome-cards" aria-label="Survivor support cards">
              {SUPPORT_WELCOME_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="sp-support-welcome-card"
                  onClick={() => handleCardSelect(card)}
                >
                  <span className="sp-card-icon">
                    <CardIcon icon={card.icon} />
                  </span>
                  <div className="sp-card-copy">
                    <strong>{tUi(language, card.titleKey, card.title)}</strong>
                    <span>{tUi(language, card.summaryKey, card.summary)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="sp-chat-log" aria-live="polite">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`sp-msg ${msg.role === 'user' ? 'sp-msg-user' : 'sp-msg-ai'}`}
              >
                {msg.aiBadge && (
                  <span className="badge ai">
                    {msg.id === 'welcome' ? enUi.helper.safety_notice : msg.aiBadge}
                  </span>
                )}
                {(msg.id === 'welcome' ? enUi.helper.welcome : msg.text)
                  .split('\n\n')
                  .map((para, idx) => (
                    <p key={`${msg.id}-p-${idx}`}>{para}</p>
                  ))}

                {msg.nextSteps && msg.nextSteps.length > 0 && (
                  <ul className="sp-report-list">
                    {msg.nextSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                )}

                {(msg.navTarget || msg.secondaryNavTarget) && (
                  <div className="sp-msg-actions">
                    {msg.navTarget && (
                      <button
                        type="button"
                        className="sp-chat-send"
                        onClick={() => navigateTarget(msg.navTarget!)}
                      >
                        {msg.navLabel}
                      </button>
                    )}
                    {msg.secondaryNavTarget && (
                      <button type="button" onClick={() => navigateTarget(msg.secondaryNavTarget!)}>
                        {msg.secondaryNavLabel}
                      </button>
                    )}
                  </div>
                )}

                {msg.openClock && (
                  <div className="sp-msg-actions">
                    <button type="button" className="sp-chat-send" onClick={onOpenCare}>
                      Open 72-hour clock
                    </button>
                  </div>
                )}

                {msg.cards && msg.cards.length > 0 && (
                  <div className="sp-report-card">
                    {msg.cards.map((card) => (
                      <div key={card.id} style={{ marginBottom: '10px' }}>
                        <strong>
                          {card.title}{' '}
                          <span className="badge warn">
                            {card.status === 'draft' ? enUi.badges.draft_not_reviewed : 'Reviewed'}
                          </span>
                        </strong>
                        <p>{card.body}</p>
                        {card.originalScript && <p className="hint">{card.originalScript}</p>}
                      </div>
                    ))}
                    <button type="button" onClick={() => showPictureCardsFallback(msg.id)}>
                      {language === 'am'
                        ? 'ትክክል አይደለም — የምስል ካርዶችን አሳይ'
                        : 'Not quite — show picture cards'}
                    </button>
                  </div>
                )}

                {msg.showPictureCards && (
                  <div className="sp-report-card" aria-label="Picture cards fallback">
                    <strong>
                      {language === 'am' ? 'የምስል ካርዶች (ርዕስ ይምረጡ)' : 'Picture cards (tap a topic)'}
                    </strong>
                    <div className="sp-msg-actions">
                      <button type="button" onClick={onOpenCare}>
                        {language === 'am' ? '⏱️ የ72 ሰዓት ህክምና' : '⏱️ 72h Medical Care'}
                      </button>
                      <button type="button" className="sp-btn-sage" onClick={onTalkToPerson}>
                        {language === 'am'
                          ? '📞 ከሰው ጋር ተነጋገር (7711)'
                          : '📞 Talk to a person (7711)'}
                      </button>
                      <button type="button" onClick={() => navigateTarget('rights')}>
                        {language === 'am' ? '🛡️ የስልክ ደህንነት እና መብቶች' : '🛡️ Digital Safety & Rights'}
                      </button>
                    </div>
                  </div>
                )}

                {msg.suggestedCenters && msg.suggestedCenters.length > 0 && (
                  <div className="sp-report-card">
                    <strong>
                      {language === 'am'
                        ? 'የሚመከሩ የድጋፍ ማዕከላት እና አማካሪዎች'
                        : 'Suggested support centers & counsellors'}
                    </strong>
                    <ul className="sp-report-list">
                      {msg.suggestedCenters.map((center) => {
                        const amCenter =
                          language === 'am' ? AMHARIC_CENTER_LABELS[center.id] : undefined;
                        return (
                          <li key={center.id}>
                            {amCenter
                              ? `${amCenter.name} (${amCenter.city})`
                              : `${center.name} (${center.city})`}{' '}
                            {center.phone && (
                              <a
                                className="sp-link-pill"
                                href={`tel:${center.phone.replace(/\s+/g, '')}`}
                              >
                                {language === 'am' ? `ደውል ${center.phone}` : `Call ${center.phone}`}
                              </a>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {msg.report && (
                  <div className="sp-report-card">
                    <strong>Prepared Confidential Report</strong>
                    <p>
                      <b>Date:</b> {msg.report.date} · <b>Timing:</b> {msg.report.timing}
                    </p>
                    <p>
                      <b>Location:</b> {msg.report.location}{' '}
                      <button
                        type="button"
                        className="sp-chip-btn"
                        onClick={requestCityWithConsent}
                      >
                        Use approximate city (optional)
                      </button>
                    </p>
                    <p>
                      <b>Summary:</b> {msg.report.concernSummary}
                    </p>
                    <p>
                      <b>Support Needed:</b> {msg.report.supportNeeded}
                    </p>
                    <p>
                      <b>Send / Contact in Ethiopia:</b>
                    </p>
                    <ul className="sp-report-list">
                      {msg.report.recommendedContacts.map((c) => (
                        <li key={c.id}>
                          {c.name} {c.phone ? `— ${c.phone}` : ''} ({c.city}){' '}
                          {onPreparePassport && (
                            <button
                              type="button"
                              className="sp-chip-btn"
                              onClick={() => onPreparePassport(msg.report!.plainText, c.id)}
                            >
                              Send encrypted report &amp; get code →
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="sp-msg-actions">
                      <button
                        type="button"
                        className="sp-chat-send"
                        onClick={() => void copyReport(msg.id, msg.report!.plainText)}
                      >
                        {copiedId === msg.id ? 'Copied!' : 'Copy report message'}
                      </button>
                      <button type="button" onClick={() => downloadReport(msg.report!)}>
                        Download (.txt)
                      </button>
                      {onPreparePassport && (
                        <button
                          type="button"
                          className="talk-person"
                          onClick={() =>
                            onPreparePassport(
                              msg.report!.plainText,
                              msg.report!.recommendedContacts[0]?.id,
                            )
                          }
                        >
                          Encrypt into Tell-Once Passport
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {msg.actions && msg.actions.length > 0 && (
                  <div className="sp-msg-actions">
                    {msg.actions.includes('confirm_report') && (
                      <button type="button" className="sp-chat-send" onClick={handleConfirmReport}>
                        {language === 'am' ? 'አዎ፣ ሪፖርት አዘጋጅ' : 'Yes, prepare report'}
                      </button>
                    )}
                    {msg.actions.includes('decline_report') && (
                      <button type="button" onClick={handleDeclineReport}>
                        {language === 'am' ? 'ውይይቱን ቀጥል' : 'Keep talking'}
                      </button>
                    )}
                    {msg.actions.includes('care') && (
                      <button type="button" onClick={onOpenCare}>
                        {language === 'am' ? 'የ72 ሰዓት እንክብካቤ ክፈት' : 'Open 72h Care'}
                      </button>
                    )}
                    {msg.actions.includes('support') && (
                      <button type="button" className="sp-btn-sage" onClick={onTalkToPerson}>
                        {language === 'am' ? 'የኢትዮጵያ ማዕከላት እና 7711' : 'Ethiopia Centers & 7711'}
                      </button>
                    )}
                    {msg.actions.includes('more') && (
                      <button type="button" onClick={onOpenMore}>
                        {language === 'am' ? 'የደህንነት መሳሪያዎች' : 'Safety tools'}
                      </button>
                    )}
                  </div>
                )}

                {msg.role === 'assistant' && (
                  <div className="sp-msg-actions" aria-label="Voice playback controls">
                    {speakingMsgId === msg.id ? (
                      <>
                        <button type="button" className="sp-chip-btn" onClick={togglePauseAudio}>
                          {isPaused ? enUi.helper.voice.resume : enUi.helper.voice.pause}
                        </button>
                        <button type="button" className="sp-chip-btn" onClick={stopMessageAudio}>
                          {enUi.helper.voice.stop_audio}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="sp-chip-btn"
                        aria-label={`Listen to message ${msg.id}`}
                        onClick={() => playMessageAudio(msg)}
                      >
                        🔊 {enUi.helper.voice.listen}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="sp-chat-bottom">
          {voiceError && (
            <p className="setup-error" role="status">
              {voiceError}
            </p>
          )}

          {isRecording && (
            <div className="sp-report-card" role="status">
              <strong>{enUi.helper.voice.recording}</strong>
              <button type="button" onClick={stopVoiceRecording}>
                {enUi.helper.voice.stop}
              </button>
            </div>
          )}

          {voiceDraft !== null && !isRecording && (
            <div className="sp-report-card">
              <label htmlFor="voice-transcript-edit">{enUi.helper.voice.preview_label}</label>
              <textarea
                id="voice-transcript-edit"
                rows={2}
                value={voiceDraft}
                onChange={(e) => setVoiceDraft(e.target.value)}
              />
              <div className="sp-msg-actions">
                <button type="button" className="sp-chat-send" onClick={confirmVoiceDraft}>
                  {enUi.helper.voice.confirm_send}
                </button>
                <button type="button" onClick={cancelVoiceDraft}>
                  {enUi.helper.voice.cancel}
                </button>
              </div>
            </div>
          )}

          <p className="hint" style={{ margin: '4px 0', fontSize: '0.78rem' }}>
            {enUi.helper.voice.privacy_note}
          </p>

          <form
            className="sp-chat-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage(input);
            }}
          >
            <input
              type="text"
              aria-label="Message AI helper"
              placeholder="Ask about safety, 72h care, PEP, scripts, or barriers…"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <button
              type="button"
              className="sp-chip-btn sp-speak-btn"
              aria-label={isRecording ? enUi.helper.voice.stop : enUi.helper.voice.start}
              onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
            >
              {isRecording ? '⏹ Stop' : '🎙️ Speak'}
            </button>
            <button type="submit" className="sp-chat-send">
              Send
            </button>
          </form>
        </div>
        <section className="sp-more-help" aria-label="More ways to get help">
          <div>
            <span className="sp-more-help-kicker">MORE WAYS TO GET HELP</span>
            <h2>No smartphone? Use a basic phone (USSD).</h2>
            <p>Access reviewed safety information with a simple feature-phone menu.</p>
          </div>
          <button type="button" className="sp-more-help-link" onClick={onOpenUssd}>
            Open basic phone mode <span aria-hidden="true">→</span>
          </button>
        </section>
      </div>
    </section>
  );
}
