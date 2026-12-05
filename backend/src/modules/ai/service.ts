import { analyzeMessage, type AnalyzeMessageResult } from '@safe-path/nlp';
import {
  AI_CONFIDENCE_CONFIRM_THRESHOLD,
  AI_CONFIDENCE_PROCEED_THRESHOLD,
  type Language,
} from '@safe-path/shared';
import { filterLlmOutput, SupportCardIdSchema, type AiIntent } from '../../lib/llm/outputFilter.js';
import {
  CLASSIFICATION_SYSTEM_PROMPT,
  looksLikePromptInjection,
  wrapUserDataForClassification,
} from '../../lib/llm/prompts.js';
import type { LlmProvider } from '../../lib/llm/provider.js';
import type { AiClassifyRequest, AiClassifyResponse } from './schema.js';

const DANGER_HELPLINE_IDS = ['helpline-placeholder-01', 'helpline-placeholder-02'];
const MAX_INJECTION_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_PER_IP = 20;
const DEFAULT_MAX_PER_SESSION = 10;
const RATE_WINDOW_MS = 60_000;

export interface AiServiceConfig {
  aiEnabled: boolean;
  provider: LlmProvider;
  reviewedContentIds: ReadonlySet<string>;
  timeoutMs?: number;
  maxPerIpPerMinute?: number;
  maxPerSessionPerMinute?: number;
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

export class AiClassificationService {
  private readonly aiEnabled: boolean;
  private readonly provider: LlmProvider;
  private readonly reviewedContentIds: ReadonlySet<string>;
  private readonly timeoutMs: number;
  private readonly maxPerIp: number;
  private readonly maxPerSession: number;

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
}
