import { analyzeMessage, type AnalyzeMessageResult } from '@safe-path/nlp';
import {
  AI_CONFIDENCE_CONFIRM_THRESHOLD,
  AI_CONFIDENCE_PROCEED_THRESHOLD,
  type Language,
} from '@safe-path/shared';
import { filterChatLlmOutput, type ChatSuggestedAction } from '../../lib/llm/chatFilter.js';
import {
  buildChatUserPrompt,
  CHAT_SYSTEM_PROMPT,
  STRICTER_RETRY_NOTICE,
} from '../../lib/llm/chatSystemPrompt.js';
import {
  formatReviewedContentForPrompt,
  selectRelevantCards,
  type SituationSummaryInput,
} from '../../lib/llm/knowledgeBase.js';
import { filterLlmOutput, SupportCardIdSchema, type AiIntent } from '../../lib/llm/outputFilter.js';
import {
  CLASSIFICATION_SYSTEM_PROMPT,
  looksLikePromptInjection,
  wrapUserDataForClassification,
} from '../../lib/llm/prompts.js';
import type { LlmChatMessage, LlmProvider } from '../../lib/llm/provider.js';
import {
  ReportDraftPayloadSchema,
  type AiChatRequest,
  type AiChatResponse,
  type AiClassifyRequest,
  type AiClassifyResponse,
  type AiReportRequest,
  type AiReportResponse,
} from './schema.js';

const DANGER_HELPLINE_IDS = ['helpline-placeholder-01', 'helpline-placeholder-02'];
const CHAT_DANGER_CARD_IDS = ['emergency-helpline-card', 'plan-step-safe-space-01'];
const MAX_INJECTION_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_PER_IP = 20;
const DEFAULT_MAX_PER_SESSION = 10;
const DEFAULT_MAX_TURNS = 8;
const RATE_WINDOW_MS = 60_000;

export interface AiServiceConfig {
  aiEnabled: boolean;
  provider: LlmProvider;
  reviewedContentIds: ReadonlySet<string>;
  timeoutMs?: number;
  maxPerIpPerMinute?: number;
  maxPerSessionPerMinute?: number;
  maxTurns?: number;
}

export class AiRateLimitError extends Error {
  constructor() {
    super('Too many classification requests');
    this.name = 'AiRateLimitError';
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

interface NormalizedRequest {
  scrubbed_text: string;
  smart_assist_enabled: boolean;
  user_previewed_scrubbed: boolean;
  rules_confidence: number;
  language_hint?: Language | undefined;
  session_id: string;
}

function normalizeRequest(req: AiClassifyRequest, clientIp: string): NormalizedRequest {
  if ('scrubbed_text' in req) {
    return req;
  }
  const out: NormalizedRequest = {
    scrubbed_text: req.text,
    smart_assist_enabled: req.smartAssistOptIn,
    user_previewed_scrubbed: true,
    rules_confidence: 0,
    session_id: `ip:${clientIp}`,
  };
  if (req.language) {
    out.language_hint = req.language;
  }
  return out;
}

function inferRulesRoutingExtras(
  text: string,
  rulesResult: AnalyzeMessageResult,
): {
  intent: AiIntent;
  understood: string;
  open_clock: boolean;
  extraIds: string[];
} {
  const lower = text.toLowerCase();
  const openClock = /\b(yesterday|last night|hours ago|two days ago|2 days ago|within 72)\b/.test(
    lower,
  );

  if (rulesResult.danger) {
    return {
      intent: 'danger',
      understood:
        'It sounds like you may be in immediate danger—did I understand that right? Your safety comes first.',
      open_clock: openClock,
      extraIds: ['emergency-helpline-card'],
    };
  }
  if (/\b(one minute|only have a minute|1 minute|in a hurry|quick)\b/.test(lower)) {
    return {
      intent: 'time_box',
      understood: 'It sounds like you only have a minute right now—did I understand that right?',
      open_clock: openClock,
      extraIds: ['timebox-one-minute-01'],
    };
  }
  if (/\bwhat is pep\b|\bpep\b/.test(lower)) {
    return {
      intent: 'glossary',
      understood: 'It sounds like you are asking what PEP means—did I understand that right?',
      open_clock: openClock,
      extraIds: ['glossary-pep-01'],
    };
  }
  if (/\bwhat is (a )?one[- ]stop\b/.test(lower)) {
    return {
      intent: 'glossary',
      understood:
        'It sounds like you are asking what a One-Stop Center is—did I understand that right?',
      open_clock: openClock,
      extraIds: ['glossary-osc-01'],
    };
  }
  if (/\b(what to say|what do i say|script)\b/.test(lower)) {
    const ids: string[] = [];
    if (/clinic|hospital|doctor|nurse/.test(lower)) ids.push('script-clinic-01');
    if (/police|officer/.test(lower)) ids.push('script-police-01');
    if (/friend|sister|family/.test(lower)) ids.push('script-friend-01');
    if (ids.length === 0) ids.push('script-hotline-01');
    return {
      intent: 'script',
      understood:
        'It sounds like you would like a gentle script for what to say—did I understand that right?',
      open_clock: openClock,
      extraIds: ids,
    };
  }
  if (/\b(no money|money|transport|bus|far|scared|privacy|stigma)\b/.test(lower)) {
    const ids: string[] = [];
    if (/no money|money|transport|bus|far/.test(lower)) ids.push('friction-cost-transport-01');
    if (/scared|privacy|stigma|afraid/.test(lower)) ids.push('friction-privacy-02');
    return {
      intent: 'barrier',
      understood:
        'It sounds like you are facing a practical or privacy concern—did I understand that right?',
      open_clock: openClock,
      extraIds: ids,
    };
  }
  if (/\b(reporting path|how do i report|police or clinic|report)\b/.test(lower)) {
    return {
      intent: 'reporting_path',
      understood:
        'It sounds like you would like to explore your reporting options—did I understand that right?',
      open_clock: openClock,
      extraIds: ['path-health-first-01', 'path-legal-aid-01', 'rights-reporting-01'],
    };
  }
  if (openClock) {
    return {
      intent: 'time_window',
      understood:
        'It sounds like this happened recently and the 72-hour clock may help—did I understand that right?',
      open_clock: true,
      extraIds: ['care-sv-window-01'],
    };
  }
  if (rulesResult.category === 'unknown') {
    return {
      intent: 'off_topic',
      understood:
        'Thank you for reaching out. Whenever you are ready, I am here to help you explore safety, 72-hour care, scripts, or support options.',
      open_clock: false,
      extraIds: [],
    };
  }
  return {
    intent: 'triage',
    understood: `It sounds like this relates to ${rulesResult.category.replace('_', ' ')} support—did I understand that right?`,
    open_clock: openClock,
    extraIds: [],
  };
}

function buildFallbackResponse(
  rulesResult: AnalyzeMessageResult,
  rawText: string,
  status: 'ok' | 'unavailable',
  source: 'rules' | 'fallback',
  mode: 'disabled' | 'rules',
  message: string,
  languageHint?: Language,
): AiClassifyResponse {
  const extras = inferRulesRoutingExtras(rawText, rulesResult);
  const isAmharic = languageHint === 'am' || rulesResult.language === 'am';
  const amharicUnderstood = rulesResult.danger
    ? 'አሁን ውይይቱን መቀጠል ለእርስዎ ደህና ነው? ደህንነትዎ ቅድሚያ ይሰጠዋል—ከታች የእርዳታ መስመሮች እና የአስቸኳይ ደህንነት መረጃ አሉ።'
    : rulesResult.category === 'unknown' && extras.extraIds.length === 0
      ? 'ስለጻፉልኝ አመሰግናለሁ። ስለ ደህንነት፣ የ72 ሰዓት ህክምና፣ የስልክ ደህንነት፣ መብቶችዎ ወይም የድጋፍ ማዕከላት (7711) መረጃ ከፈለጉ ከታች ያሉትን ካርዶች መምረጥ ይችላሉ።'
      : 'የጠየቁትን የድጋፍ ርዕስ በትክክል እንደተረዳሁት እርግጠኛ ነኝ? ከታች ያሉትን ዝርዝር ካርዶች ይመልከቱ።';
  const boostedConfidence =
    extras.extraIds.length > 0 ? Math.max(rulesResult.confidence, 0.78) : rulesResult.confidence;

  const routingMode = rulesResult.danger
    ? 'proceed'
    : boostedConfidence >= AI_CONFIDENCE_PROCEED_THRESHOLD
      ? 'proceed'
      : boostedConfidence >= AI_CONFIDENCE_CONFIRM_THRESHOLD
        ? 'confirm'
        : 'picture_cards';

  const contentIds = rulesResult.danger
    ? Array.from(new Set([...DANGER_HELPLINE_IDS, ...extras.extraIds, ...rulesResult.content_ids]))
    : extras.extraIds.length > 0
      ? extras.extraIds
      : rulesResult.content_ids;

  const response: AiClassifyResponse = {
    mode,
    message,
    status,
    source,
    ai_label: 'AI',
    talk_to_person: true,
    category: rulesResult.category,
    intent: extras.intent,
    understood: isAmharic ? amharicUnderstood : extras.understood,
    open_clock: extras.open_clock,
    show_picture_cards: !rulesResult.danger && routingMode === 'picture_cards',
    danger: rulesResult.danger,
    danger_signals: rulesResult.danger_signals,
    confidence: boostedConfidence,
    content_ids: contentIds,
    contentIds,
    needs_clarification: rulesResult.danger ? false : routingMode !== 'proceed',
    routing_mode: routingMode,
    script: rulesResult.script,
    language: rulesResult.language,
  };
  if (rulesResult.tfgbv_subtype) {
    response.tfgbv_subtype = rulesResult.tfgbv_subtype;
  }
  return response;
}

function formatSituationSummary(summary?: SituationSummaryInput): string {
  if (!summary) return 'none provided';
  const parts: string[] = [];
  if (summary.topic) parts.push(`topic=${summary.topic}`);
  if (summary.immediateSafety) parts.push(`immediate_safety=${summary.immediateSafety}`);
  if (summary.childrenInvolved !== undefined) parts.push(`children=${summary.childrenInvolved}`);
  if (summary.injury !== undefined) parts.push(`injury=${summary.injury}`);
  if (summary.timeSinceIncident) parts.push(`timing=${summary.timeSinceIncident}`);
  if (summary.desiredSupport) parts.push(`wants=${summary.desiredSupport}`);
  return parts.length > 0 ? parts.join(', ') : 'none provided';
}

function buildChatRulesFallback(
  rulesResult: AnalyzeMessageResult,
  rawText: string,
  status: 'ok' | 'unavailable',
  source: 'rules' | 'fallback',
  mode: 'disabled' | 'rules',
  retrievedCardIds: string[],
  languageHint?: Language,
): AiChatResponse {
  const lang: Language = languageHint ?? rulesResult.language;
  const isAm = lang === 'am';
  const lower = rawText.toLowerCase();
  const wantsReport = /\b(report|document|prepare|record)\b|ሪፖርት/.test(lower);

  if (rulesResult.danger) {
    return {
      mode,
      status: 'ok',
      source: 'rules',
      ai_label: 'AI',
      reply: isAm
        ? 'ደህንነትዎ ቅድሚያ ይሰጠዋል። አሁን አስቸኳይ ሁኔታ ላይ ከሆኑ ከታች ያሉትን ሚስጥራዊ የእርዳታ መስመሮች እና የደህንነት አማራጮችን ይመልከቱ፤ በማንኛውም ጊዜ Esc መጫን ይችላሉ።'
        : 'Your safety comes first right now. Confidential emergency options and support services are shown below, and you can press Esc at any time to return to the calendar.',
      language: lang,
      content_ids: CHAT_DANGER_CARD_IDS,
      follow_up_question: isAm
        ? 'አሁን ውይይቱን መቀጠል ለእርስዎ ደህና ነው?'
        : 'Is it safe for you to keep reading right now?',
      suggested_actions: ['support', 'safety_plan'],
      start_report: false,
      needs_human: true,
      risk_flag: true,
      danger: true,
      category: rulesResult.category,
      retrieved_card_ids: retrievedCardIds,
    };
  }

  const actions: ChatSuggestedAction[] = ['support'];
  if (rulesResult.category === 'sexual') actions.push('care');
  if (rulesResult.category === 'tech_facilitated') actions.push('more');
  if (wantsReport) actions.push('start_report');

  const isLegalOrRights =
    /\b(law|legal|right|rights|divorce|custody|property|marriage|workplace)\b|መብት|ህግ|ፍቺ/.test(
      lower,
    );
  const isTech =
    rulesResult.category === 'tech_facilitated' ||
    /\b(phone|spyware|track|messages|password|online|photo)\b|ስልክ/.test(lower);
  const isHealth =
    rulesResult.category === 'sexual' ||
    /\b(pep|clinic|hospital|doctor|72|assault|rape|hurt|injury)\b|ህክምና|ሆስፒታል/.test(lower);
  const isEconomic =
    rulesResult.category === 'economic' ||
    /\b(money|salary|bank|transport|job|work)\b|ገንዘብ/.test(lower);
  const isOffTopic =
    rulesResult.category === 'unknown' &&
    !isLegalOrRights &&
    !isTech &&
    !isHealth &&
    !isEconomic &&
    !/\b(help|scared|afraid|unsafe|hurt|pain|sad|cry|crying|alone|trapped|worried|stress|problem|trouble|issue|home|husband|partner|boyfriend|family|friend|sister|mother|shelter|ewla|report|vault|passport|hi|hello|hey|selam)\b|እርዳታ|ፈራሁ|ችግር|ሰላም|ደህና/.test(
      lower,
    );

  if (isLegalOrRights && !actions.includes('rights')) actions.push('rights');

  let reply: string;
  let followUp: string | null;

  if (isOffTopic) {
    actions.length = 0;
    reply = isAm
      ? 'ይህ ከአገልግሎቴ ውጭ ነው። እኔ ልረዳዎት የምችለው ስለ ሴቶች ደህንነት፣ የ72 ሰዓት የህክምና እንክብካቤ፣ የኢትዮጵያ የሴቶች መብትና ህግ፣ የስልክ ደህንነት፣ ወይም ሚስጥራዊ የድጋፍ አገልግሎቶች ብቻ ነው።'
      : "This is outside my context. I can only help with women's safety, 72-hour health care, Ethiopian women's rights and laws, digital safety, or finding confidential support services.";
    followUp = null;
  } else if (isLegalOrRights) {
    reply = isAm
      ? 'ስለ ኢትዮጵያ ህግ እና የሴቶች መብቶች መጠየቅዎ ጥሩ ነው። እኔ ጠበቃ ባልሆንም በኢትዮጵያ ህግ (የተሻሻለው የቤተሰብ ህግ፣ የወንጀል ህግ እና የአሰሪና ሰራተኛ ህግ) ሴቶች ከጥቃት፣ ከአስገዳጅ ጋብቻ እና ከስራ ቦታ ትንኮሳ የመጠበቅ፣ እንዲሁም የንብረት እና የልጆች ማሳደግ መብት አላቸው። የመብቶች ገጽ ላይ ዝርዝር መረጃዎችን ማየት ወይም ከEWLA ነጻ የህግ ምክር ማግኘት ይችላሉ።'
      : 'Asking about your rights under Ethiopian law is an important step. While I am not a lawyer, Ethiopian law (including the Revised Family Code, Criminal Code, and Labour Proclamation) protects women from physical, sexual, and workplace abuse, forced marriage, and unfair denial of property or child custody. You can browse plain-language Ethiopian laws in the Rights section or speak with free legal aid at EWLA.';
    followUp = isAm
      ? 'በተለይ የትኛው ጉዳይ ላይ መረጃ ይፈልጋሉ—የቤተሰብ/ፍቺ መብት፣ የስራ ቦታ፣ ወይም ሪፖርት ስለማድረግ?'
      : 'Which area would help you most right now—family and divorce rights, workplace protection, or how reporting works?';
  } else if (isHealth) {
    reply = isAm
      ? 'የህክምና እንክብካቤ ለማግኘት ማሰብዎ በጣም አስፈላጊ ነው። በኢትዮጵያ የመንግስት ሆስፒታል One-Stop ማዕከላት ፖሊስ ሳይጠይቁ ነጻ እና ሚስጥራዊ የህክምና እንክብካቤ እና የ72 ሰዓት መከላከያ መድሃኒት (PEP) ማግኘት ይችላሉ።'
      : 'Taking care of your health comes first. At public hospital One-Stop Centers in Ethiopia, you can receive free, confidential medical care and 72-hour prevention (PEP) without having to file a police report first.';
    followUp = isAm
      ? 'ጉዳዩ የተፈጠረው በቅርብ 72 ሰዓታት ውስጥ ነው ወይስ ከዚያ በፊት?'
      : 'Did this happen within the last 72 hours, or longer ago?';
  } else if (isTech) {
    reply = isAm
      ? 'ስልክዎ ወይም መልዕክቶችዎ እየተከታተሉ እንደሆነ ማሰብዎ በጣም አስጨናቂ ነው። በተጋራ ስልክ ላይ ድንገተኛ ለውጥ ማድረግ ጥርጣሬ ሊፈጥር ስለሚችል በጥንቃቄ መጠቀም እና በማንኛውም ጊዜ Esc በመጫን ወደ ቀን መቁጠሪያው መመለስ ይችላሉ።'
      : 'It is understandable to feel uneasy if someone is checking or tracking your phone. On a shared device, sudden changes to settings or deleting apps can raise suspicion, so you can use Esc anytime to return to the calendar disguise.';
    followUp = isAm
      ? 'አሁን የሚያነጋግሩበት መሳሪያ የራስዎ ብቻ ነው ወይስ የሚጋሩት?'
      : 'Is the phone you are using right now private, or does someone else check it?';
  } else if (isEconomic) {
    reply = isAm
      ? 'የገንዘብ ወይም የትራንስፖርት እጥረት እርዳታ ለማግኘት ከባድ ሊያደርገው ይችላል። በመንግስት ሆስፒታሎች ያሉ One-Stop ማዕከላት እና EWLA ነጻ አገልግሎት ይሰጣሉ።'
      : 'Money or transport barriers can make reaching help feel very hard. Public hospital One-Stop Centers and EWLA legal aid offer free, confidential support so cost does not have to stop you.';
    followUp = isAm
      ? 'አሁን በአቅራቢያዎ የሚገኝ ነጻ አገልግሎት እንድንፈልግ ይፈልጋሉ?'
      : 'Would you like to look at free support services near your area?';
  } else {
    reply = isAm
      ? 'ስለተናገሩት ነገር አመሰግናለሁ፤ ብቻዎን አይደሉም። በራስዎ ፍጥነት አማራጮችን ማየት ይችላሉ፤ ምንም ነገር እንዲያደርጉ አይገደዱም።'
      : 'Thank you for sharing what you are going through. You are not alone, and you are in control of every step you choose to take next.';
    followUp = isAm
      ? 'በአሁኑ ጊዜ በጣም የሚያስፈልግዎት ነገር ምንድን ነው—የደህንነት እቅድ፣ የህክምና መረጃ፣ መብቶችዎን ማወቅ፣ ወይም ከባለሙያ ጋር መነጋገር?'
      : 'What feels most helpful to focus on right now—your safety, health care, Ethiopian laws and rights, or talking with someone?';
  }

  return {
    mode,
    status,
    source,
    ai_label: 'AI',
    reply,
    language: lang,
    content_ids: retrievedCardIds.slice(0, 3),
    follow_up_question: followUp,
    suggested_actions: actions,
    start_report: wantsReport,
    needs_human: false,
    risk_flag: false,
    danger: false,
    category: rulesResult.category,
    retrieved_card_ids: retrievedCardIds,
  };
}

export class AiClassificationService {
  private readonly aiEnabled: boolean;
  private readonly provider: LlmProvider;
  private readonly reviewedContentIds: ReadonlySet<string>;
  private readonly timeoutMs: number;
  private readonly maxPerIp: number;
  private readonly maxPerSession: number;
  private readonly maxTurns: number;

  // Counters only — never store message text or request bodies.
  private readonly injectionCounters = new Map<string, number>();
  private readonly ipBuckets = new Map<string, RateBucket>();
  private readonly sessionBuckets = new Map<string, RateBucket>();

  constructor(config: AiServiceConfig) {
    this.aiEnabled = config.aiEnabled;
    this.provider = config.provider;
    this.reviewedContentIds = config.reviewedContentIds;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxPerIp = config.maxPerIpPerMinute ?? DEFAULT_MAX_PER_IP;
    this.maxPerSession = config.maxPerSessionPerMinute ?? DEFAULT_MAX_PER_SESSION;
    this.maxTurns = config.maxTurns ?? DEFAULT_MAX_TURNS;
  }

  private checkBucket(buckets: Map<string, RateBucket>, key: string, limit: number): void {
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || now >= existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return;
    }
    if (existing.count >= limit) {
      throw new AiRateLimitError();
    }
    existing.count += 1;
  }

  async classify(rawReq: AiClassifyRequest, clientIp: string): Promise<AiClassifyResponse> {
    const req = normalizeRequest(rawReq, clientIp);
    this.checkBucket(this.ipBuckets, clientIp, this.maxPerIp);
    this.checkBucket(this.sessionBuckets, req.session_id, this.maxPerSession);

    // 1. Always run on-device rules first.
    const rulesResult = analyzeMessage(
      req.scrubbed_text,
      req.language_hint ? { languageHint: req.language_hint } : {},
    );

    // 2. Danger always wins and routes to helplines FIRST without calling LLM.
    if (rulesResult.danger) {
      return buildFallbackResponse(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'rules',
        'rules',
        'Danger detected; routing to helplines first.',
      );
    }

    // 3. Track injection-looking inputs by counter only (never store text).
    if (looksLikePromptInjection(req.scrubbed_text)) {
      const prev = this.injectionCounters.get(req.session_id) ?? 0;
      const next = prev + 1;
      this.injectionCounters.set(req.session_id, next);
      if (next >= MAX_INJECTION_ATTEMPTS) {
        return buildFallbackResponse(
          rulesResult,
          req.scrubbed_text,
          'unavailable',
          'fallback',
          'rules',
          'LLM unavailable; using on-device rules fallback.',
        );
      }
      return buildFallbackResponse(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'fallback',
        'rules',
        'Using on-device rules fallback.',
      );
    }
    if ((this.injectionCounters.get(req.session_id) ?? 0) >= MAX_INJECTION_ATTEMPTS) {
      return buildFallbackResponse(
        rulesResult,
        req.scrubbed_text,
        'unavailable',
        'fallback',
        'rules',
        'LLM unavailable; using on-device rules fallback.',
      );
    }

    // 4. Gate LLM: must be enabled globally, smart_assist ON, previewed, and low rules confidence.
    if (!this.aiEnabled || !req.smart_assist_enabled) {
      return buildFallbackResponse(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'rules',
        'disabled',
        'Server AI classification is disabled; use on-device rules engine.',
      );
    }
    const wantsNonEnglishAi =
      (req.language_hint && req.language_hint !== 'en') || rulesResult.language !== 'en';
    if (
      !req.user_previewed_scrubbed ||
      (req.rules_confidence >= AI_CONFIDENCE_PROCEED_THRESHOLD && !wantsNonEnglishAi)
    ) {
      return buildFallbackResponse(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'rules',
        'rules',
        'Classified with on-device rules.',
        req.language_hint,
      );
    }

    // 5. Call LLM with strict delimiters, timeout, and output filter.
    try {
      const llmRes = await this.provider.classify({
        systemPrompt: CLASSIFICATION_SYSTEM_PROMPT,
        userPrompt: wrapUserDataForClassification(
          req.scrubbed_text,
          req.language_hint ?? rulesResult.language,
        ),
        timeoutMs: this.timeoutMs,
      });

      const filtered = filterLlmOutput(llmRes.rawText, this.reviewedContentIds);
      if (!filtered) {
        return buildFallbackResponse(
          rulesResult,
          req.scrubbed_text,
          'unavailable',
          'fallback',
          'rules',
          'LLM output invalid; using on-device rules fallback.',
          req.language_hint,
        );
      }

      const rulesExtras = inferRulesRoutingExtras(req.scrubbed_text, rulesResult);

      // If LLM flags danger, helplines must come first.
      if (filtered.danger) {
        const mergedIds = Array.from(new Set([...DANGER_HELPLINE_IDS, ...filtered.content_ids]));
        const dangerResponse: AiClassifyResponse = {
          mode: 'llm',
          message: 'Danger detected; routing to helplines first.',
          status: 'ok',
          source: 'llm',
          ai_label: 'AI',
          talk_to_person: true,
          category: filtered.category,
          intent: 'danger',
          understood:
            filtered.understood ?? 'I understood you may be in immediate danger. Is that right?',
          open_clock: filtered.open_clock ?? rulesExtras.open_clock,
          show_picture_cards: false,
          danger: true,
          danger_signals: filtered.danger_signals,
          confidence: filtered.confidence,
          content_ids: mergedIds,
          contentIds: mergedIds,
          needs_clarification: false,
          routing_mode: 'proceed',
          script: filtered.script,
          language: filtered.language,
        };
        if (filtered.tfgbv_subtype) {
          dangerResponse.tfgbv_subtype = filtered.tfgbv_subtype;
        }
        return dangerResponse;
      }

      // If LLM returns low confidence (< 0.5), fall back to picture cards.
      if (filtered.confidence < AI_CONFIDENCE_CONFIRM_THRESHOLD) {
        return {
          ...buildFallbackResponse(
            rulesResult,
            req.scrubbed_text,
            'ok',
            'fallback',
            'rules',
            'Low confidence; showing picture cards.',
          ),
          understood:
            filtered.understood ??
            'I want to make sure I understood you. Would you like to pick a picture card?',
          show_picture_cards: true,
          routing_mode: 'picture_cards',
          needs_clarification: true,
        };
      }

      const routingMode =
        filtered.confidence >= AI_CONFIDENCE_PROCEED_THRESHOLD ? 'proceed' : 'confirm';

      const okResponse: AiClassifyResponse = {
        mode: 'llm',
        message: 'Classified with smart assist.',
        status: 'ok',
        source: 'llm',
        ai_label: 'AI',
        talk_to_person: true,
        category: filtered.category,
        intent: filtered.intent ?? rulesExtras.intent,
        understood: filtered.understood ?? rulesExtras.understood,
        open_clock: filtered.open_clock ?? rulesExtras.open_clock,
        show_picture_cards: false,
        danger: false,
        danger_signals: filtered.danger_signals,
        confidence: filtered.confidence,
        content_ids: filtered.content_ids,
        contentIds: filtered.content_ids,
        needs_clarification: routingMode !== 'proceed',
        routing_mode: routingMode,
        script: filtered.script,
        language: filtered.language,
      };
      if (filtered.tfgbv_subtype) {
        okResponse.tfgbv_subtype = filtered.tfgbv_subtype;
      }
      if (filtered.support_card_id) {
        const parsedCard = SupportCardIdSchema.safeParse(filtered.support_card_id);
        if (parsedCard.success) {
          okResponse.support_card_id = parsedCard.data;
        }
      }
      return okResponse;
    } catch {
      return buildFallbackResponse(
        rulesResult,
        req.scrubbed_text,
        'unavailable',
        'fallback',
        'rules',
        'LLM unavailable; using on-device rules fallback.',
      );
    }
  }

  async chat(req: AiChatRequest, clientIp: string): Promise<AiChatResponse> {
    this.checkBucket(this.ipBuckets, clientIp, this.maxPerIp);
    this.checkBucket(this.sessionBuckets, req.session_id, this.maxPerSession);

    // 1. Always run on-device rules & danger check first.
    const rulesResult = analyzeMessage(
      req.scrubbed_text,
      req.language_hint ? { languageHint: req.language_hint } : {},
    );

    // Retrieve top 3-5 reviewed cards grounded in the query + situation summary.
    const relevantCards = selectRelevantCards(
      req.scrubbed_text,
      {
        ...req.situation_summary,
        topic: req.situation_summary?.topic ?? rulesResult.category,
      },
      5,
    );
    const retrievedCardIds = relevantCards.map((c) => c.id);

    // 2. Danger ALWAYS wins and never calls the LLM.
    if (rulesResult.danger) {
      return buildChatRulesFallback(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'rules',
        'rules',
        retrievedCardIds,
        req.language_hint,
      );
    }

    // 3. Prompt-injection check on current message and recent turns.
    const hasInjection =
      looksLikePromptInjection(req.scrubbed_text) ||
      req.history.some((turn) => looksLikePromptInjection(turn.text));

    if (hasInjection) {
      const prev = this.injectionCounters.get(req.session_id) ?? 0;
      this.injectionCounters.set(req.session_id, prev + 1);
      return buildChatRulesFallback(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'fallback',
        'rules',
        retrievedCardIds,
        req.language_hint,
      );
    }
    if ((this.injectionCounters.get(req.session_id) ?? 0) >= MAX_INJECTION_ATTEMPTS) {
      return buildChatRulesFallback(
        rulesResult,
        req.scrubbed_text,
        'unavailable',
        'fallback',
        'rules',
        retrievedCardIds,
        req.language_hint,
      );
    }

    // 4. Gate LLM behind AI_ENABLED.
    if (!this.aiEnabled) {
      return buildChatRulesFallback(
        rulesResult,
        req.scrubbed_text,
        'ok',
        'rules',
        'disabled',
        retrievedCardIds,
        req.language_hint,
      );
    }

    // 5. Build grounded prompt with last N redacted turns + REVIEWED_CONTENT.
    const recentHistory = req.history.slice(-this.maxTurns);
    const reviewedContentBlock = formatReviewedContentForPrompt(relevantCards);
    const allowedContentIds = new Set(retrievedCardIds);

    const userPrompt = buildChatUserPrompt({
      scrubbedMessage: req.scrubbed_text,
      languageHint: req.language_hint ?? rulesResult.language,
      situationSummaryText: formatSituationSummary(req.situation_summary),
      reviewedContentBlock,
    });

    const messages: LlmChatMessage[] = [
      ...recentHistory.map((turn) => ({
        role: turn.role,
        content: turn.text,
      })),
      { role: 'user', content: userPrompt },
    ];

    const invokeProvider = async (systemPrompt: string): Promise<string> => {
      if (this.provider.chat) {
        const res = await this.provider.chat({
          systemPrompt,
          messages,
          timeoutMs: this.timeoutMs,
          maxTokens: 900,
        });
        return res.rawText;
      }
      // Fallback for providers/mocks that only implement classify()
      const combined = messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
      const res = await this.provider.classify({
        systemPrompt,
        userPrompt: combined,
        timeoutMs: this.timeoutMs,
      });
      return res.rawText;
    };

    try {
      const firstRaw = await invokeProvider(CHAT_SYSTEM_PROMPT);
      let filtered = filterChatLlmOutput(firstRaw, allowedContentIds);

      // Retry once with stricter instruction if output filter rejects.
      if (!filtered.ok) {
        const retryRaw = await invokeProvider(`${CHAT_SYSTEM_PROMPT}\n\n${STRICTER_RETRY_NOTICE}`);
        filtered = filterChatLlmOutput(retryRaw, allowedContentIds);
      }

      if (!filtered.ok || !filtered.output) {
        return buildChatRulesFallback(
          rulesResult,
          req.scrubbed_text,
          'unavailable',
          'fallback',
          'rules',
          retrievedCardIds,
          req.language_hint,
        );
      }

      const out = filtered.output;
      const finalContentIds = out.risk_flag
        ? Array.from(new Set([...CHAT_DANGER_CARD_IDS, ...out.content_ids]))
        : out.content_ids;

      return {
        mode: 'llm',
        status: 'ok',
        source: 'llm',
        ai_label: 'AI',
        reply: out.reply,
        language: out.language,
        content_ids: finalContentIds,
        follow_up_question: out.follow_up_question,
        suggested_actions: out.suggested_actions,
        start_report: out.start_report,
        needs_human: out.needs_human || out.risk_flag,
        risk_flag: out.risk_flag,
        danger: out.risk_flag,
        category: rulesResult.category,
        retrieved_card_ids: retrievedCardIds,
      };
    } catch {
      return buildChatRulesFallback(
        rulesResult,
        req.scrubbed_text,
        'unavailable',
        'fallback',
        'rules',
        retrievedCardIds,
        req.language_hint,
      );
    }
  }

  async generateReport(req: AiReportRequest, clientIp: string): Promise<AiReportResponse> {
    this.checkBucket(this.ipBuckets, clientIp, this.maxPerIp);
    this.checkBucket(this.sessionBuckets, req.session_id, this.maxPerSession);

    const c = req.checklist;
    const isAm = req.language === 'am';
    const val = (s?: string) => (s && s.trim() ? s.trim() : 'not provided');
    const desc = val(c.what_happened);
    const when = val(c.when);
    const where = val(c.where);
    const who = val(c.who);
    const helpWanted = val(c.help_wanted);
    const audience = val(c.audience);

    const analysis = analyzeMessage(desc, { languageHint: req.language });
    const riskSignals = analysis.danger_signals.map((sig) => ({
      signal: sig,
      quoted_words: desc.slice(0, 240),
    }));

    const helpList =
      helpWanted === 'not provided'
        ? ['not provided']
        : helpWanted
            .split(/,|;| and /i)
            .map((s) => s.trim())
            .filter(Boolean);

    const buildTemplateDraft = () => ({
      title: isAm ? 'ሚስጥራዊ የድጋፍ እና የሁኔታ መዝገብ' : 'Confidential Support & Incident Record',
      cover_note: isAm
        ? `ይህ መዝገብ በተገልጋዩ ቃል የተዘጋጀ ሲሆን የሚጋራው ለ: ${audience} (በፈቃድዎ ብቻ) ነው።`
        : `This record was prepared in the survivor's own words. Intended recipient: ${audience} (shared only with explicit consent).`,
      summary: isAm
        ? `እንደ ተገልጋዩ መግለጫ (${when}፣ ${where})፡ ${desc}`
        : `As described by the survivor (${when}, ${where}): ${desc}`,
      timeline: [when !== 'not provided' ? `${when}: ${desc}` : desc],
      incident: {
        description: desc,
        date: when,
        location_general: where,
        frequency: /\b(ongoing|every|months|years|always|often|ሁልጊዜ)\b/i.test(when)
          ? 'ongoing'
          : when === 'not provided'
            ? 'not provided'
            : 'reported incident',
      },
      parties: {
        relationship: who,
        name_token: '[LOCAL_ONLY]',
      },
      injuries_reported: val(c.injuries),
      children_involved: val(c.children_involved),
      witnesses: val(c.witnesses),
      previous_reports: val(c.previous_reports),
      help_requested: helpList,
      evidence: req.evidence_metadata,
      safe_contact: val(c.safe_contact),
      risk_signals: riskSignals,
      language: req.language,
    });

    const checklistHasInjection = [desc, when, where, who, helpWanted, audience].some((field) =>
      looksLikePromptInjection(field),
    );

    if (!this.aiEnabled || checklistHasInjection) {
      return {
        mode: this.aiEnabled ? 'rules' : 'disabled',
        status: 'ok',
        source: 'rules',
        draft: buildTemplateDraft(),
      };
    }

    const reportSystemPrompt = `You format a survivor's redacted checklist into a neutral, factual JSON report draft.
Rules:
- Use ONLY the facts provided in CHECKLIST_DATA. Never invent dates, places, names, diagnoses, legal conclusions, or phone numbers.
- Write neutrally ("As described by the survivor...") using her own words wherever possible.
- Use "not provided" for any missing field.
- Return ONLY valid JSON matching the exact schema.`;

    const reportUserPrompt = `LANGUAGE: ${req.language}\nCHECKLIST_DATA:\n${JSON.stringify({
      checklist: c,
      evidence_metadata: req.evidence_metadata,
    })}`;

    try {
      const raw = this.provider.chat
        ? (
            await this.provider.chat({
              systemPrompt: reportSystemPrompt,
              messages: [{ role: 'user', content: reportUserPrompt }],
              timeoutMs: this.timeoutMs,
              maxTokens: 1200,
            })
          ).rawText
        : (
            await this.provider.classify({
              systemPrompt: reportSystemPrompt,
              userPrompt: reportUserPrompt,
              timeoutMs: this.timeoutMs,
            })
          ).rawText;

      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = ReportDraftPayloadSchema.safeParse(JSON.parse(cleaned));
      if (!parsed.success) {
        return {
          mode: 'rules',
          status: 'unavailable',
          source: 'fallback',
          draft: buildTemplateDraft(),
        };
      }
      return {
        mode: 'llm',
        status: 'ok',
        source: 'llm',
        draft: {
          ...parsed.data,
          evidence: req.evidence_metadata,
        },
      };
    } catch {
      return {
        mode: 'rules',
        status: 'unavailable',
        source: 'fallback',
        draft: buildTemplateDraft(),
      };
    }
  }
}
