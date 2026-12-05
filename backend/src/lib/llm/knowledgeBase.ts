import { AI_CARD_CATALOG, type AiCatalogCard } from '@safe-path/content';
import type { Language } from '@safe-path/shared';

export interface KnowledgeCard {
  id: string;
  title: string;
  topics: string[];
  languages: Language[];
  factualText: string;
  servicePointer: string;
  keywords: string[];
}

export interface SituationSummaryInput {
  topic?: string | undefined;
  immediateSafety?: 'unknown' | 'safe' | 'unsafe' | undefined;
  childrenInvolved?: boolean | undefined;
  injury?: boolean | undefined;
  timeSinceIncident?: 'within_72h' | 'past_72h' | 'ongoing' | 'unknown' | undefined;
  desiredSupport?: string | undefined;
}

interface CardEnrichment {
  topics: string[];
  servicePointer: string;
  keywords: string[];
  amharicSummary?: string;
}

const CARD_ENRICHMENTS: Record<string, CardEnrichment> = {
  'emergency-helpline-card': {
    topics: ['physical', 'danger', 'child_safety', 'immediate_safety'],
    servicePointer: 'EWLA National Helpline / Police / One-Stop Center directory',
    keywords: [
      'danger',
      'unsafe',
      'hit',
      'beat',
      'threat',
      'kill',
      'weapon',
      'emergency',
      'help now',
      'አደጋ',
      'መታኝ',
      'ፈራሁ',
    ],
    amharicSummary: 'አስቸኳይ ደህንነት እና ሚስጥራዊ የእርዳታ መስመሮች።',
  },
  'friction-cost-transport-01': {
    topics: ['economic', 'barrier', 'health_care', 'support'],
    servicePointer: 'Public hospital One-Stop Centers (free care) & EWLA helpline',
    keywords: [
      'money',
      'cost',
      'transport',
      'bus',
      'broke',
      'salary',
      'bank',
      'financial',
      'pay',
      'ገንዘብ',
      'ትራንስፖርት',
      'ስራ',
    ],
  },
  'friction-privacy-02': {
    topics: ['psychological', 'barrier', 'privacy', 'stigma'],
    servicePointer: 'Confidential counsellors & One-Stop Center privacy desk',
    keywords: [
      'scared',
      'afraid',
      'privacy',
      'stigma',
      'ashamed',
      'secret',
      'family find out',
      'ፈራሁ',
      'ሚስጥር',
      'እፍረት',
    ],
  },
  'timebox-one-minute-01': {
    topics: ['physical', 'time_box', 'immediate_safety'],
    servicePointer: 'Quick Exit (Esc) & EWLA helpline',
    keywords: ['quick', 'hurry', 'one minute', '1 minute', 'fast', 'short time', 'ቶሎ', 'አንድ ደቂቃ'],
  },
  'script-hotline-01': {
    topics: ['psychological', 'script', 'find_help'],
    servicePointer: 'EWLA National Toll-Free Helpline',
    keywords: ['what to say', 'call', 'hotline', 'helpline', 'phone call', 'ስልክ', 'ምን ልበል'],
  },
  'script-clinic-01': {
    topics: ['sexual', 'physical', 'script', 'health_care'],
    servicePointer: 'Hospital One-Stop Center female nurse',
    keywords: ['clinic', 'hospital', 'doctor', 'nurse', 'what to say', 'ሆስፒታል', 'ክሊኒክ', 'ሐኪም'],
  },
  'script-police-01': {
    topics: ['physical', 'sexual', 'script', 'reporting_path', 'know_rights'],
    servicePointer: 'Police Specialised Family Protection Desk',
    keywords: ['police', 'officer', 'report', 'what to say', 'ፖሊስ', 'ሪፖርት'],
  },
  'script-friend-01': {
    topics: ['psychological', 'physical', 'script', 'support'],
    servicePointer: 'Trusted friend or family member',
    keywords: ['friend', 'sister', 'family', 'tell someone', 'talk to', 'ጓደኛ', 'እህት', 'ቤተሰብ'],
  },
  'glossary-pep-01': {
    topics: ['sexual', 'health_care', 'glossary'],
    servicePointer: 'Hospital One-Stop Center 72-hour PEP care',
    keywords: [
      'pep',
      'hiv',
      'medicine',
      '72',
      'hours',
      'exposure',
      'rape',
      'assault',
      'መድሃኒት',
      '72 ሰዓት',
    ],
  },
  'glossary-osc-01': {
    topics: ['sexual', 'physical', 'health_care', 'glossary'],
    servicePointer: 'Ethiopian Public Hospital One-Stop Centers',
    keywords: ['one-stop', 'one stop', 'center', 'clinic', 'hospital', 'ማዕከል', 'ሆስፒታል'],
  },
  'path-health-first-01': {
    topics: ['sexual', 'physical', 'health_care', 'reporting_path'],
    servicePointer: 'Hospital One-Stop Center (no police report required first)',
    keywords: [
      'health',
      'medical',
      'hospital',
      'without police',
      'clinic first',
      'injury',
      'hurt',
      'ህክምና',
      'ጉዳት',
    ],
  },
  'path-legal-aid-01': {
    topics: ['economic', 'harmful_practice', 'know_rights', 'reporting_path', 'divorce'],
    servicePointer: 'EWLA Free Legal Aid',
    keywords: [
      'legal',
      'lawyer',
      'law',
      'ethiopian law',
      'women right',
      'women rights',
      'rights',
      'divorce',
      'custody',
      'property',
      'workplace',
      'harassment',
      'መብት',
      'ህግ',
      'ጠበቃ',
      'ፍቺ',
    ],
  },
  'rights-reporting-01': {
    topics: [
      'physical',
      'sexual',
      'harmful_practice',
      'trafficking',
      'know_rights',
      'reporting_path',
    ],
    servicePointer: 'Police Specialised Unit & Legal Aid options',
    keywords: [
      'report',
      'police',
      'rights',
      'law',
      'ethiopian',
      'forced marriage',
      'early marriage',
      'child marriage',
      'trafficking',
      'ሪፖርት',
      'ፖሊስ',
      'ያለ እድሜ ጋብቻ',
    ],
  },
  'plan-step-safe-space-01': {
    topics: ['physical', 'child_safety', 'safety_plan'],
    servicePointer: 'Local Safe Space / Shelter Directory',
    keywords: [
      'safe',
      'leave',
      'escape',
      'shelter',
      'home',
      'children',
      'kids',
      'plan',
      'ደህንነት',
      'መጠለያ',
      'ልጆች',
    ],
  },
  'care-sv-window-01': {
    topics: ['sexual', 'health_care', 'time_window'],
    servicePointer: '72-Hour Care Guide & One-Stop Centers',
    keywords: [
      'rape',
      'sexual',
      'assault',
      'yesterday',
      'last night',
      'hours ago',
      '72',
      'wash',
      'ጥቃት',
      'ትናንት',
    ],
  },
  'tech-abuse-monitoring-01': {
    topics: ['tech_facilitated', 'phone_safety', 'digital_safety'],
    servicePointer: 'Digital & Phone Safety Tools',
    keywords: [
      'phone',
      'spyware',
      'track',
      'tracking',
      'messages',
      'password',
      'online',
      'blackmail',
      'photos',
      'ስልክ',
      'መልዕክት',
      'ፎቶ',
    ],
  },
};

function stripTodoMarker(body: string): string {
  return body.replace(/\s*TODO_REVIEW:[\s\S]*$/i, '').trim();
}

function buildKnowledgeBase(): KnowledgeCard[] {
  return AI_CARD_CATALOG.map((card: AiCatalogCard): KnowledgeCard => {
    const enrichment = CARD_ENRICHMENTS[card.id] ?? {
      topics: [card.kind],
      servicePointer: 'Support Directory',
      keywords: [],
    };
    const cleanBody = stripTodoMarker(card.body);
    const factualText = enrichment.amharicSummary
      ? `${cleanBody} (${enrichment.amharicSummary})`
      : cleanBody;

    return {
      id: card.id,
      title: card.title,
      topics: enrichment.topics,
      languages: enrichment.amharicSummary ? ['en', 'am'] : ['en'],
      factualText,
      servicePointer: enrichment.servicePointer,
      keywords: enrichment.keywords,
    };
  });
}

export const KNOWLEDGE_BASE: readonly KnowledgeCard[] = buildKnowledgeBase();

export function selectRelevantCards(
  query: string,
  situationSummary: SituationSummaryInput = {},
  topK = 5,
): KnowledgeCard[] {
  const normalizedQuery = query.toLowerCase();
  const tokens = normalizedQuery
    .split(/[\s,.;:!?()[\]"']+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const scored = KNOWLEDGE_BASE.map((card) => {
    let score = 0;

    // Keyword phrase and token matching
    for (const kw of card.keywords) {
      if (normalizedQuery.includes(kw)) {
        score += kw.includes(' ') ? 5 : 3;
      }
    }
    for (const tok of tokens) {
      if (card.title.toLowerCase().includes(tok)) score += 2;
      if (card.factualText.toLowerCase().includes(tok)) score += 1;
    }

    // Situation summary boosts
    if (situationSummary.topic && card.topics.includes(situationSummary.topic)) {
      score += 4;
    }
    if (situationSummary.immediateSafety === 'unsafe' && card.topics.includes('immediate_safety')) {
      score += 5;
    }
    if (situationSummary.injury && card.topics.includes('health_care')) {
      score += 4;
    }
    if (
      situationSummary.timeSinceIncident === 'within_72h' &&
      card.topics.includes('time_window')
    ) {
      score += 5;
    }
    if (situationSummary.childrenInvolved && card.topics.includes('child_safety')) {
      score += 4;
    }
    if (situationSummary.desiredSupport && card.topics.includes(situationSummary.desiredSupport)) {
      score += 3;
    }

    return { card, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const top = scored.filter((item) => item.score > 0).slice(0, Math.max(3, Math.min(topK, 5)));
  if (top.length >= 3) {
    return top.map((item) => item.card);
  }

  // Ensure at least 3 general reviewed cards are always available for grounding.
  const fallbackIds = ['plan-step-safe-space-01', 'path-legal-aid-01', 'script-hotline-01'];
  const selected = new Map<string, KnowledgeCard>(top.map((item) => [item.card.id, item.card]));
  for (const id of fallbackIds) {
    if (selected.size >= 3) break;
    const found = KNOWLEDGE_BASE.find((c) => c.id === id);
    if (found) selected.set(found.id, found);
  }
  return Array.from(selected.values());
}

export function formatReviewedContentForPrompt(cards: readonly KnowledgeCard[]): string {
  return cards
    .map(
      (c) =>
        `- content_id: "${c.id}" | title: "${c.title}" | service: "${c.servicePointer}" | facts: "${c.factualText}"`,
    )
    .join('\n');
}
