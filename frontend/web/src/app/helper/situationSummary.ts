import { analyzeMessage, type AnalyzeMessageResult } from '@safe-path/nlp';

export interface SituationSummary {
  topic?: string | undefined;
  immediateSafety: 'unknown' | 'safe' | 'unsafe';
  childrenInvolved?: boolean | undefined;
  injury?: boolean | undefined;
  timeSinceIncident: 'within_72h' | 'past_72h' | 'ongoing' | 'unknown';
  desiredSupport?: string | undefined;
  askedQuestions: string[];
  usedVariantIds: string[];
}

export interface BackendSituationSummary {
  topic?: string;
  immediateSafety?: 'unknown' | 'safe' | 'unsafe';
  childrenInvolved?: boolean;
  injury?: boolean;
  timeSinceIncident?: 'within_72h' | 'past_72h' | 'ongoing' | 'unknown';
  desiredSupport?: string;
}

export interface RedactedChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export function createEmptySituationSummary(
  timingStatus?: 'within72' | 'past72' | null,
): SituationSummary {
  return {
    immediateSafety: 'unknown',
    timeSinceIncident:
      timingStatus === 'within72'
        ? 'within_72h'
        : timingStatus === 'past72'
          ? 'past_72h'
          : 'unknown',
    askedQuestions: [],
    usedVariantIds: [],
  };
}

export function updateSituationSummary(
  prev: SituationSummary,
  redactedText: string,
  analysis: AnalyzeMessageResult,
  timingStatus?: 'within72' | 'past72' | null,
): SituationSummary {
  const lower = redactedText.toLowerCase();
  const next: SituationSummary = {
    ...prev,
    askedQuestions: [...prev.askedQuestions],
    usedVariantIds: [...prev.usedVariantIds],
  };

  if (analysis.category !== 'unknown') {
    next.topic = analysis.category;
  }

  if (
    analysis.danger ||
    /\b(unsafe|not safe|in danger|right now|threatening|hitting|attacking|አደጋ|ደህና አይደለሁም)\b/.test(
      lower,
    )
  ) {
    next.immediateSafety = 'unsafe';
  } else if (/\b(i am safe|safe right now|safe for now|ደህና ነኝ)\b/.test(lower)) {
    next.immediateSafety = 'safe';
  }

  if (/\b(child|children|kid|kids|daughter|son|baby|ልጅ|ልጆች)\b/.test(lower)) {
    next.childrenInvolved = true;
  }

  if (/\b(hurt|injury|injured|bleeding|bruise|pain|wound|ጉዳት|ደም)\b/.test(lower)) {
    next.injury = true;
  }

  if (
    timingStatus === 'within72' ||
    /\b(yesterday|last night|today|hours ago|just happened|within 72|ትናንት|ዛሬ)\b/.test(lower)
  ) {
    next.timeSinceIncident = 'within_72h';
  } else if (/\b(months|years|every day|always|ongoing|for a long time|ሁልጊዜ)\b/.test(lower)) {
    next.timeSinceIncident = 'ongoing';
  } else if (timingStatus === 'past72' && next.timeSinceIncident === 'unknown') {
    next.timeSinceIncident = 'past_72h';
  }

  if (/\b(report|document|record|prepare|ሪፖርት)\b/.test(lower)) {
    next.desiredSupport = 'report';
  } else if (/\b(clinic|hospital|doctor|nurse|pep|medical|health|ህክምና|ሆስፒታል)\b/.test(lower)) {
    next.desiredSupport = 'health_care';
  } else if (/\b(talk to someone|counselor|counsellor|person|helpline|ባለሙያ)\b/.test(lower)) {
    next.desiredSupport = 'talk_to_someone';
  } else if (/\b(safe place|shelter|safety plan|leave|escape|መጠለያ)\b/.test(lower)) {
    next.desiredSupport = 'safety_plan';
  } else if (/\b(rights|law|legal|divorce|custody|መብት|ጠበቃ)\b/.test(lower)) {
    next.desiredSupport = 'information';
  }

  return next;
}

export function toBackendSituationSummary(summary: SituationSummary): BackendSituationSummary {
  const out: BackendSituationSummary = {
    immediateSafety: summary.immediateSafety,
    timeSinceIncident: summary.timeSinceIncident,
  };
  if (summary.topic) out.topic = summary.topic;
  if (summary.childrenInvolved !== undefined) out.childrenInvolved = summary.childrenInvolved;
  if (summary.injury !== undefined) out.injury = summary.injury;
  if (summary.desiredSupport) out.desiredSupport = summary.desiredSupport;
  return out;
}

export function buildRedactedHistoryTurns(
  messages: ReadonlyArray<{ id: string; role: 'user' | 'assistant'; text: string }>,
  maxTurns = 8,
): RedactedChatTurn[] {
  return messages
    .filter((m) => m.id !== 'welcome' && m.text.trim().length > 0)
    .slice(-maxTurns)
    .map((m) => ({
      role: m.role,
      text: analyzeMessage(m.text).redactedText.slice(0, 1800),
    }));
}
