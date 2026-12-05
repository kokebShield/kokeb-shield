import { AI_CARD_BY_ID, type AiCatalogCard } from '@safe-path/content';
import { analyzeMessage } from '@safe-path/nlp';
import { API_BASE_PATH, API_ROUTES, type Category, type Language } from '@safe-path/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SavedChatMessage, SavedPrivateNote } from '../../lib/crypto/survivorHistoryStore.js';
import { getLocaleUi, tUi } from '../../lib/i18n.js';
import { createAsrProvider } from '../../lib/voice/asr.js';
import {
  detectTimezoneLocation,
  ETHIOPIA_SUPPORT_RESOURCES,
  findNearestSupportResource,
  type EthiopiaSupportResource,
  type GeoCoords,
} from '../data/ethiopiaSupport.js';
import { CardIcon } from './CardIcon.js';
import {
  getCardLocalizedContent,
  SUPPORT_WELCOME_CARDS,
  WELCOME_MESSAGE,
  type SupportCardNavTarget,
  type SupportWelcomeCard,
} from './cards.js';
import {
  ALL_REPORT_FIELDS,
  buildCompletenessSummary,
  buildLocalReportDraft,
  createInitialReportState,
  formatReportPlainText,
  getMissingRequiredFields,
  getQuestionPrompt,
  getReportIntroMessage,
  isCreateNowCommand,
  isSkipCommand,
  isStopCommand,
  isWithin72HoursText,
  isYesCommand,
  REPORT_QUESTIONS,
  toRedactedChecklistPayload,
  type ReportBuilderState,
  type ReportDraft,
} from './reportBuilder.js';
import { ReportBuilderPanel } from './ReportBuilderPanel.js';
import { buildOnDeviceRulesReply } from './rulesResponder.js';
import {
  buildRedactedHistoryTurns,
  createEmptySituationSummary,
  toBackendSituationSummary,
  updateSituationSummary,
  type SituationSummary,
} from './situationSummary.js';

export type TimingStatus = 'within72' | 'past72' | null;

type ChatAction =
  | 'care'
  | 'support'
  | 'more'
  | 'confirm_report'
  | 'decline_report'
  | 'start_report'
  | 'safety_plan'
  | 'vault'
  | 'rights';

type StructuredReport = {
  date: string;
  timing: string;
  location: string;
  concernSummary: string;
  supportNeeded: string;
  recommendedContacts: Array<{ id: string; name: string; phone?: string; city: string }>;
  plainText: string;
};

interface BackendChatResponse {
  mode: 'disabled' | 'rules' | 'llm';
  status: 'ok' | 'unavailable';
  source: 'llm' | 'rules' | 'fallback';
  ai_label: 'AI';
  reply: string;
  language: Language;
  content_ids: string[];
  follow_up_question: string | null;
  suggested_actions: Array<
    'care' | 'support' | 'more' | 'start_report' | 'safety_plan' | 'vault' | 'rights'
  >;
  start_report: boolean;
  needs_human: boolean;
  risk_flag: boolean;
  danger: boolean;
  category: Category;
  retrieved_card_ids: string[];
}

type ChatMessage = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  aiBadge?: string;
  followUpQuestion?: string | null;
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
  savedSituationSummary,
  savedReportDraft,
  historyHydratedVersion = 0,
  historyApproved = true,
  onToggleHistoryApproval,
  onHistoryChange,
  onSaveVaultNote,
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
  savedSituationSummary?: SituationSummary;
  savedReportDraft?: ReportBuilderState;
  historyHydratedVersion?: number;
  historyApproved?: boolean;
  onToggleHistoryApproval?: (approved: boolean) => void;
  onHistoryChange?: (
    messages: SavedChatMessage[],
    userHistory: string[],
    situationSummary?: SituationSummary,
    reportDraft?: ReportBuilderState,
  ) => void;
  onSaveVaultNote?: (entry: SavedPrivateNote) => void;
}) {
  const [input, setInput] = useState('');
  const [userHistory, setUserHistory] = useState<string[]>(() => savedUserHistory ?? []);
  const [situationSummary, setSituationSummary] = useState<SituationSummary>(
    () => savedSituationSummary ?? createEmptySituationSummary(timingStatus),
  );
  const [reportState, setReportState] = useState<ReportBuilderState>(
    () => savedReportDraft ?? createInitialReportState(),
  );
  const [reportOffered, setReportOffered] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [detectedCoords, setDetectedCoords] = useState<GeoCoords | null>(null);
  const [detectedLocation, setDetectedLocation] = useState<string>(detectTimezoneLocation);
  const [showCardsGrid, setShowCardsGrid] = useState(true);
  const isAm = language === 'am';
  const enUi = useMemo(() => getLocaleUi(language), [language]);
  const [sessionId] = useState(() => `web-${crypto.randomUUID()}`);

  // Voice Input (ASR) behind provider abstraction
  const asr = useMemo(() => createAsrProvider(), []);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceDraftRef = useRef('');

  useEffect(() => {
    return () => {
      asr.stop();
    };
  }, [asr]);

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
    if (savedSituationSummary) {
      setSituationSummary(savedSituationSummary);
    }
    if (savedReportDraft) {
      setReportState(savedReportDraft);
    }
  }, [
    historyHydratedVersion,
    savedMessages,
    savedUserHistory,
    savedSituationSummary,
    savedReportDraft,
  ]);

  useEffect(() => {
    if (!onHistoryChange) return;
    const hasInteraction =
      messages.some((m) => m.id !== 'welcome') ||
      userHistory.length > 0 ||
      reportState.phase !== 'idle';
    if (!hasInteraction) return;
    const serializable: SavedChatMessage[] = messages.map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      ...(m.aiBadge ? { aiBadge: m.aiBadge } : {}),
      ...(m.followUpQuestion !== undefined ? { followUpQuestion: m.followUpQuestion } : {}),
      ...(m.actions ? { suggestedActions: m.actions } : {}),
      ...(m.nextSteps ? { nextSteps: m.nextSteps } : {}),
      ...(m.showPictureCards !== undefined ? { showPictureCards: m.showPictureCards } : {}),
      ...(m.openClock !== undefined ? { openClock: m.openClock } : {}),
      ...(m.report ? { report: m.report } : {}),
    }));
    onHistoryChange(serializable, userHistory, situationSummary, reportState);
  }, [messages, userHistory, situationSummary, reportState, onHistoryChange]);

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

  const startGuidedReport = (skipConfirm = false) => {
    const hasProgress = Object.values(reportState.checklist).some((c) => c.status !== 'missing');
    if (reportState.paused || reportState.pausedByDanger || hasProgress) {
      const resumePhase =
        reportState.pausedFromPhase &&
        reportState.pausedFromPhase !== 'idle' &&
        reportState.pausedFromPhase !== 'done'
          ? reportState.pausedFromPhase
          : 'asking';

      if (resumePhase === 'collecting_files') {
        setReportState((prev) => ({
          ...prev,
          phase: 'collecting_files',
          paused: false,
          pausedByDanger: false,
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `a-rep-res-${Date.now()}`,
            role: 'assistant',
            aiBadge: isAm ? 'AI · ማስረጃ ፋይሎች' : 'AI · Evidence Files',
            text: isAm
              ? 'ካቆምንበት እንቀጥል። ፎቶዎች፣ ስክሪንሾቶች ወይም ሰነዶች ካሉዎት ከታች ማከል ወይም መዝለል ይችላሉ።'
              : 'Let us continue from where we paused. You can attach photos, screenshots, or documents below, or skip.',
          },
        ]);
        return;
      }

      if (resumePhase === 'reviewing' && reportState.draft) {
        setReportState((prev) => ({
          ...prev,
          phase: 'reviewing',
          paused: false,
          pausedByDanger: false,
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `a-rep-res-${Date.now()}`,
            role: 'assistant',
            aiBadge: isAm ? 'AI · ረቂቅ ሪፖርት' : 'AI · Report Draft',
            text: isAm
              ? 'የተቀመጠው ረቂቅ ሪፖርት ከታች ተከፍቷል።'
              : 'Your saved report draft is open below for review.',
          },
        ]);
        return;
      }

      if (resumePhase === 'consenting' && reportState.draft) {
        setReportState((prev) => ({
          ...prev,
          phase: 'consenting',
          paused: false,
          pausedByDanger: false,
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `a-rep-res-${Date.now()}`,
            role: 'assistant',
            aiBadge: isAm ? 'AI · ፈቃድ እና ማጋራት' : 'AI · Save or Share',
            text: isAm
              ? 'የተቀመጠውን ሪፖርት ከታች ማስቀመጥ ወይም ማጋራት ይችላሉ።'
              : 'Your confirmed report is ready below to save or share.',
          },
        ]);
        return;
      }

      if (reportState.currentFieldIndex < ALL_REPORT_FIELDS.length) {
        const key = ALL_REPORT_FIELDS[reportState.currentFieldIndex]!;
        setReportState((prev) => ({
          ...prev,
          phase: 'asking',
          paused: false,
          pausedByDanger: false,
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `a-rep-res-${Date.now()}`,
            role: 'assistant',
            aiBadge: isAm ? 'AI · የሪፖርት አዘጋጅ' : 'AI · Guided Report',
            text: isAm
              ? `ካቆምንበት እንቀጥል።\n\n${getQuestionPrompt(key, language)}`
              : `Let us continue your saved draft from where we paused.\n\n${getQuestionPrompt(key, language)}`,
          },
        ]);
        return;
      }
    }

    if (skipConfirm) {
      const fresh = createInitialReportState();
      fresh.phase = 'asking';
      setReportState(fresh);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-rep-q0-${Date.now()}`,
          role: 'assistant',
          aiBadge: isAm ? 'AI · የሪፖርት አዘጋጅ' : 'AI · Guided Report',
          text: getQuestionPrompt('what_happened', language),
        },
      ]);
      return;
    }

    const fresh = createInitialReportState();
    fresh.phase = 'confirm_start';
    setReportState(fresh);
    setMessages((prev) => [
      ...prev,
      {
        id: `a-rep-intro-${Date.now()}`,
        role: 'assistant',
        aiBadge: isAm ? 'AI · የሪፖርት አዘጋጅ' : 'AI · Guided Report',
        text: getReportIntroMessage(language),
      },
    ]);
  };

  const draftGuidedReport = async (nextState: ReportBuilderState, replyLang: Language) => {
    let draft: ReportDraft = buildLocalReportDraft(nextState, replyLang);
    try {
      const res = await fetch(`${API_BASE_PATH}${API_ROUTES.AI_REPORT}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          checklist: toRedactedChecklistPayload(nextState),
          evidence_metadata: nextState.evidence.map((ev) => ({
            id: ev.id,
            fileType: ev.mimeType,
            addedAt: ev.addedAt,
            description: ev.description || 'Supporting file',
            sha256: ev.sha256,
          })),
          language: replyLang,
          session_id: sessionId,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { draft?: Omit<ReportDraft, 'includeRiskSignals'> };
        if (data.draft) {
          // Restore local unredacted values on-device while keeping clean AI structure
          const localDraft = buildLocalReportDraft(nextState, replyLang);
          draft = {
            ...data.draft,
            incident: localDraft.incident,
            parties: localDraft.parties,
            safe_contact: localDraft.safe_contact,
            includeRiskSignals: data.draft.risk_signals.length > 0,
          };
        }
      }
    } catch {
      // Offline fallback already built in `draft`
    }

    setReportState({ ...nextState, phase: 'reviewing', draft });
    setMessages((prev) => [
      ...prev,
      {
        id: `a-rep-rev-${Date.now()}`,
        role: 'assistant',
        aiBadge: isAm ? 'AI · ረቂቅ ሪፖርት' : 'AI · Report Draft Ready',
        text: isAm
          ? 'ረቂቅ ሪፖርቱ ከታች ተዘጋጅቷል። ማንኛውንም ክፍል ማስተካከል ወይም መሰረዝ ይችላሉ። እስኪያረጋግጡ ድረስ ምንም ነገር አይጋራም።'
          : 'Your draft report is ready below. You can edit any field or toggle sections. Nothing is finalized or shared until you confirm.',
      },
    ]);
  };

  const handleConfirmReport = () => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: isAm ? 'አዎ፣ ሪፖርት አዘጋጅ' : 'Yes, please prepare a report',
    };
    setMessages((prev) => [...prev, userMsg]);
    startGuidedReport(true);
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
    const isAmharicQuery = language === 'am' || /[\u1200-\u137F]/.test(trimmed);
    const replyLang: Language = isAmharicQuery ? 'am' : language;
    const replyId = `a-${Date.now() + 1}`;

    // Danger ALWAYS short-circuits first (even mid-report) and never calls the LLM.
    if (analysis.danger) {
      if (reportState.phase !== 'idle' && reportState.phase !== 'done') {
        setReportState((prev) => ({
          ...prev,
          paused: true,
          pausedFromPhase: prev.phase,
          phase: 'idle',
          pausedByDanger: true,
        }));
      }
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
            replyLang === 'am'
              ? 'AI · አስቸኳይ ደህንነት (እርዳታ መስመር ቅድሚያ)'
              : 'AI · Immediate Safety (Helplines First)',
          text:
            replyLang === 'am'
              ? 'አሁን ውይይቱን መቀጠል ለእርስዎ ደህና ነው? ደህንነትዎ ቅድሚያ ይሰጠዋል—የአስቸኳይ ደህንነት ካርድ እና ሚስጥራዊ የእርዳታ መስመሮች ከታች አሉ፤ በማንኛውም ጊዜ Esc መጫን ይችላሉ። (የሪፖርት ረቂቅዎ በመሳሪያዎ ላይ ተቀምጧል፣ በኋላ መቀጠል ይችላሉ።)'
              : 'Is it safe for you to continue chatting right now? Your safety comes first—the emergency card and confidential helplines are below, and you can press Esc anytime.',
          cards: emergencyCards,
          suggestedCenters: pickSuggestedCenters(analysis.category, true),
          actions: ['support'],
        },
      ]);
      setInput('');
      return;
    }

    // Active guided report flow
    if (reportState.phase !== 'idle' && reportState.phase !== 'done') {
      setMessages((prev) => [...prev, userMsg]);
      setInput('');

      if (isStopCommand(trimmed)) {
        setReportState((prev) => ({
          ...prev,
          paused: true,
          pausedFromPhase: prev.phase,
          phase: 'idle',
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: replyId,
            role: 'assistant',
            text:
              replyLang === 'am'
                ? 'እሺ፣ ረቂቁን በመሳሪያዎ ላይ በሚስጥር አስቀምጫለሁ። በማንኛውም ጊዜ "ሪፖርት ቀጥል" ብለው መቀጠል ይችላሉ።'
                : 'Okay, I have saved your draft privately on this device. You can say "resume report" anytime to continue.',
          },
        ]);
        return;
      }

      if (reportState.phase === 'confirm_start') {
        if (isYesCommand(trimmed)) {
          const next = { ...reportState, phase: 'asking' as const, currentFieldIndex: 0 };
          setReportState(next);
          setMessages((prev) => [
            ...prev,
            {
              id: replyId,
              role: 'assistant',
              aiBadge: replyLang === 'am' ? 'AI · የሪፖርት አዘጋጅ' : 'AI · Guided Report',
              text: getQuestionPrompt('what_happened', replyLang),
            },
          ]);
        } else {
          setReportState((prev) => ({ ...prev, phase: 'idle' }));
          setMessages((prev) => [
            ...prev,
            {
              id: replyId,
              role: 'assistant',
              text:
                replyLang === 'am'
                  ? 'ምንም ችግር የለም። በፈለጉት ጊዜ እንነጋገር።'
                  : 'Of course, there is no pressure at all. We can just keep talking.',
            },
          ]);
        }
        return;
      }

      if (reportState.phase === 'asking') {
        if (isCreateNowCommand(trimmed)) {
          setReportState((prev) => ({ ...prev, phase: 'collecting_files' }));
          setMessages((prev) => [
            ...prev,
            {
              id: replyId,
              role: 'assistant',
              aiBadge: replyLang === 'am' ? 'AI · ማስረጃ ፋይሎች' : 'AI · Evidence Files',
              text:
                replyLang === 'am'
                  ? 'እሺ፣ ተጨማሪ አማራጭ ጥያቄዎችን አቁሜአለሁ። ሪፖርቱን ከማዘጋጀቴ በፊት የሚደግፉ ፎቶዎች፣ ስክሪንሾቶች ወይም ሰነዶች አሉዎት? ከታች ማከል ወይም መዝለል ይችላሉ።'
                  : 'Okay, I will skip the remaining optional questions. Before I prepare the report, do you have any photos, screenshots, or documents to attach? You can add them below or skip.',
            },
          ]);
          return;
        }

        const currentKey = ALL_REPORT_FIELDS[reportState.currentFieldIndex]!;
        const isRequired = REPORT_QUESTIONS[currentKey].required;
        const skipped = isSkipCommand(trimmed);
        const updatedChecklist = {
          ...reportState.checklist,
          [currentKey]: skipped
            ? { value: '', status: isRequired ? ('missing' as const) : ('skipped' as const) }
            : { value: trimmed, status: 'provided' as const },
        };

        const extraCards =
          currentKey === 'when' && !skipped && isWithin72HoursText(trimmed)
            ? resolveCatalogCards(['care-sv-window-01', 'glossary-pep-01'])
            : [];

        const nextIdx = reportState.currentFieldIndex + 1;
        if (nextIdx < ALL_REPORT_FIELDS.length) {
          const nextKey = ALL_REPORT_FIELDS[nextIdx]!;
          setReportState({
            ...reportState,
            checklist: updatedChecklist,
            currentFieldIndex: nextIdx,
          });
          setMessages((prev) => [
            ...prev,
            {
              id: replyId,
              role: 'assistant',
              aiBadge: replyLang === 'am' ? 'AI · የሪፖርት አዘጋጅ' : 'AI · Guided Report',
              text:
                extraCards.length > 0
                  ? `${replyLang === 'am' ? 'ይህ በ72 ሰዓት ውስጥ ስለሆነ የህክምና እንክብካቤ መረጃ ከታች አለ።' : 'Because this was recent, confidential 72-hour health care information is below.'}\n\n${getQuestionPrompt(nextKey, replyLang)}`
                  : getQuestionPrompt(nextKey, replyLang),
              ...(extraCards.length > 0 ? { cards: extraCards, actions: ['care' as const] } : {}),
            },
          ]);
        } else {
          setReportState({
            ...reportState,
            checklist: updatedChecklist,
            phase: 'collecting_files',
          });
          setMessages((prev) => [
            ...prev,
            {
              id: replyId,
              role: 'assistant',
              aiBadge: replyLang === 'am' ? 'AI · ማስረጃ ፋይሎች' : 'AI · Evidence Files',
              text:
                replyLang === 'am'
                  ? 'አመሰግናለሁ። የተፈጠረውን ነገር የሚደግፉ ፎቶዎች፣ የመልዕክት ስክሪንሾቶች ወይም የህክምና ወረቀቶች አሉዎት? ከታች ማከል ወይም መዝለል ይችላሉ።'
                  : 'Thank you. Do you have any photos, messages, screenshots, or medical papers that support what happened? You can attach them in the panel below or skip.',
            },
          ]);
        }
        return;
      }

      if (reportState.phase === 'checking') {
        const missing = getMissingRequiredFields(reportState);
        if (missing.length > 0 && !/^(continue|proceed|yes|ቀጥል|አዎ)$/i.test(trimmed)) {
          const targetKey = missing[0]!;
          const updatedChecklist = {
            ...reportState.checklist,
            [targetKey]: isSkipCommand(trimmed)
              ? { value: 'not provided', status: 'skipped' as const }
              : { value: trimmed, status: 'provided' as const },
          };
          const nextState = { ...reportState, checklist: updatedChecklist };
          const stillMissing = getMissingRequiredFields(nextState);
          if (stillMissing.length > 0) {
            setReportState(nextState);
            setMessages((prev) => [
              ...prev,
              {
                id: replyId,
                role: 'assistant',
                text: `${buildCompletenessSummary(nextState, replyLang)}\n\n${getQuestionPrompt(stillMissing[0]!, replyLang)}`,
              },
            ]);
            return;
          }
          await draftGuidedReport(nextState, replyLang);
          return;
        }
        await draftGuidedReport(reportState, replyLang);
        return;
      }
    }

    // Natural report requests should open the guided report flow immediately.
    const directReportRequest =
      /\b(i want to report|want to report|report this|file a report|file report)\b/.test(lower);

    // Trigger guided report builder if she asks to report/document/resume (or says resume/continue when paused)
    if (
      directReportRequest ||
      /\b(prepare a report|make a report|write a report|create a report|start report|resume report|continue report|document this|official report)\b|ሪፖርት/.test(
        lower,
      ) ||
      ((reportState.paused || reportState.pausedByDanger) &&
        /^(resume|continue|continue it|resume it|ቀጥል|እንቀጥል)\b/i.test(lower)) ||
      (reportOffered && /^(yes|yeah|yep|ok|okay|sure|please|አዎ|እሺ)\b/i.test(lower))
    ) {
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      startGuidedReport(false);
      return;
    }

    if (reportOffered && /^(no|not now|later|skip|አይ)\b/i.test(lower)) {
      setInput('');
      setReportOffered(false);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: replyId,
          role: 'assistant',
          text:
            replyLang === 'am'
              ? 'ምንም ችግር የለም፤ በራስዎ ፍጥነት እንቀጥል።'
              : 'Of course, there is no rush at all. Take your time and let me know what you would like to focus on.',
        },
      ]);
      return;
    }

    const nextSummary = updateSituationSummary(
      situationSummary,
      analysis.redactedText,
      analysis,
      timingStatus,
    );
    const rulesReply = buildOnDeviceRulesReply(trimmed, analysis, nextSummary, replyLang);
    const updatedSummary: SituationSummary = {
      ...nextSummary,
      usedVariantIds: [...nextSummary.usedVariantIds, rulesReply.variantId],
      askedQuestions: rulesReply.questionKey
        ? [...nextSummary.askedQuestions, rulesReply.questionKey]
        : nextSummary.askedQuestions,
    };
    setSituationSummary(updatedSummary);

    const initialCards = resolveCatalogCards(rulesReply.contentIds);

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: replyId,
        role: 'assistant',
        aiBadge: isAmharicQuery ? 'AI · በመሳሪያ ላይ' : 'AI · On-device support',
        text: rulesReply.reply,
        followUpQuestion: rulesReply.followUpQuestion,
        cards: initialCards,
        showPictureCards: rulesReply.showOptionalTopics,
        suggestedCenters:
          rulesReply.contentIds.length > 0 ? pickSuggestedCenters(analysis.category, false) : [],
        actions: rulesReply.actions,
      },
    ]);
    setInput('');

    const redactedHistory = buildRedactedHistoryTurns(messages, 8);

    try {
      const res = await fetch(`${API_BASE_PATH}${API_ROUTES.AI_CHAT}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          scrubbed_text: analysis.redactedText,
          history: redactedHistory,
          language_hint: replyLang,
          situation_summary: toBackendSituationSummary(updatedSummary),
          session_id: sessionId,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as BackendChatResponse;
      if (data.mode !== 'llm' && !data.danger && !data.risk_flag) {
        return;
      }

      if (data.danger || data.risk_flag) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === replyId
              ? {
                  ...m,
                  aiBadge: isAmharicQuery
                    ? 'AI · አስቸኳይ ደህንነት (እርዳታ መስመር ቅድሚያ)'
                    : 'AI · Immediate Safety (Helplines First)',
                  text: data.reply,
                  followUpQuestion: data.follow_up_question,
                  cards: resolveCatalogCards(
                    Array.from(new Set(['emergency-helpline-card', ...data.content_ids])),
                  ),
                  showPictureCards: false,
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
      const mappedActions: ChatAction[] = [];
      if (data.start_report) {
        mappedActions.push('confirm_report', 'decline_report');
        setReportOffered(true);
      }
      for (const act of data.suggested_actions) {
        if (act === 'start_report') {
          if (!mappedActions.includes('confirm_report')) mappedActions.push('confirm_report');
        } else if (!mappedActions.includes(act)) {
          mappedActions.push(act);
        }
      }
      if (!mappedActions.includes('support')) {
        mappedActions.push('support');
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId
            ? {
                ...m,
                aiBadge:
                  data.mode === 'llm'
                    ? isAmharicQuery
                      ? 'AI · ውይይት'
                      : 'AI · Conversational'
                    : isAmharicQuery
                      ? 'AI · በመሳሪያ ላይ'
                      : 'AI · On-device rules',
                text: data.reply,
                followUpQuestion: data.follow_up_question,
                cards: selectedCards,
                showPictureCards: false,
                suggestedCenters:
                  data.needs_human || selectedCards.length > 0
                    ? pickSuggestedCenters(data.category, false)
                    : [],
                actions: mappedActions,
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

                {msg.followUpQuestion && (
                  <p
                    className="sp-follow-up-question"
                    style={{ fontWeight: 500, marginTop: '6px' }}
                  >
                    {msg.followUpQuestion}
                  </p>
                )}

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
                    {msg.actions.includes('safety_plan') && (
                      <button type="button" onClick={() => navigateTarget('care')}>
                        {language === 'am' ? 'የደህንነት እቅድ' : 'Safety plan'}
                      </button>
                    )}
                    {msg.actions.includes('vault') && (
                      <button type="button" onClick={() => navigateTarget('vault')}>
                        {language === 'am' ? 'ሚስጥራዊ ማስቀመጫ' : 'Evidence Vault'}
                      </button>
                    )}
                    {msg.actions.includes('rights') && (
                      <button type="button" onClick={() => navigateTarget('rights')}>
                        {language === 'am' ? 'መብቶችዎን ይወቁ' : 'Know your rights'}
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

          <ReportBuilderPanel
            state={reportState}
            language={language}
            onAddEvidence={(meta) =>
              setReportState((prev) => ({ ...prev, evidence: [...prev.evidence, meta] }))
            }
            onUpdateEvidenceDescription={(id, description) =>
              setReportState((prev) => ({
                ...prev,
                evidence: prev.evidence.map((ev) => (ev.id === id ? { ...ev, description } : ev)),
              }))
            }
            onRemoveEvidence={(id) =>
              setReportState((prev) => ({
                ...prev,
                evidence: prev.evidence.filter((ev) => ev.id !== id),
              }))
            }
            onFinishFilesStep={() => {
              const missing = getMissingRequiredFields(reportState);
              if (missing.length > 0) {
                setReportState((prev) => ({ ...prev, phase: 'checking' }));
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `a-rep-chk-${Date.now()}`,
                    role: 'assistant',
                    text: `${buildCompletenessSummary(reportState, language)}\n\n${getQuestionPrompt(missing[0]!, language)}`,
                  },
                ]);
              } else {
                void draftGuidedReport(reportState, language);
              }
            }}
            onUpdateDraft={(draft) => setReportState((prev) => ({ ...prev, draft }))}
            onConfirmDraft={() =>
              setReportState((prev) => ({ ...prev, phase: 'consenting', confirmed: true }))
            }
            onPauseReport={() => {
              setReportState((prev) => ({
                ...prev,
                paused: true,
                pausedFromPhase: prev.phase,
                phase: 'idle',
              }));
              setMessages((prev) => [
                ...prev,
                {
                  id: `a-rep-pause-${Date.now()}`,
                  role: 'assistant',
                  text: isAm
                    ? 'ረቂቁ በመሳሪያዎ ላይ ተቀምጧል። በማንኛውም ጊዜ "ሪፖርት ቀጥል" ብለው መቀጠል ይችላሉ።'
                    : 'Your draft is saved privately on this device. Say "resume report" whenever you want to continue.',
                },
              ]);
            }}
            onSaveToVaultOnly={(draft) => {
              void (async () => {
                const plain = formatReportPlainText(draft);
                const digest = await crypto.subtle.digest(
                  'SHA-256',
                  new TextEncoder().encode(plain),
                );
                const hashHex = Array.from(new Uint8Array(digest), (b) =>
                  b.toString(16).padStart(2, '0'),
                ).join('');
                onSaveVaultNote?.({
                  id: `report-vault-${Date.now()}`,
                  note: plain,
                  hashHex,
                  timestamp: new Date().toISOString(),
                });
              })();
              setReportState((prev) => ({ ...prev, phase: 'done' }));
              setMessages((prev) => [
                ...prev,
                {
                  id: `a-rep-vault-${Date.now()}`,
                  role: 'assistant',
                  text: isAm
                    ? 'ሪፖርቱ በመሳሪያዎ Encrypted Evidence Vault ውስጥ ተቀምጧል፤ ወደ ማንም አልተላከም።'
                    : 'Saved to your encrypted Evidence Vault on this device only. Nothing was shared with anyone.',
                },
              ]);
            }}
            {...(onPreparePassport ? { onPreparePassport } : {})}
          />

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
