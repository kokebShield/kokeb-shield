import { analyzeMessage } from '@safe-path/nlp';
import type { Language } from '@safe-path/shared';

export type ReportPhase =
  | 'idle'
  | 'confirm_start'
  | 'asking'
  | 'collecting_files'
  | 'checking'
  | 'drafting'
  | 'reviewing'
  | 'consenting'
  | 'done';

export type RequiredFieldKey =
  'what_happened' | 'when' | 'where' | 'who' | 'help_wanted' | 'audience';

export type OptionalFieldKey =
  'injuries' | 'children_involved' | 'witnesses' | 'previous_reports' | 'safe_contact';

export type ChecklistFieldKey = RequiredFieldKey | OptionalFieldKey;
export type FieldStatus = 'missing' | 'provided' | 'skipped';

export interface ChecklistItem {
  value: string;
  status: FieldStatus;
}

export interface EvidenceFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  addedAt: string;
  description: string;
}

export interface ReportDraft {
  title: string;
  cover_note: string;
  summary: string;
  timeline: string[];
  incident: {
    description: string;
    date: string;
    location_general: string;
    frequency: string;
  };
  parties: {
    relationship: string;
    name_token: string;
  };
  injuries_reported: string;
  children_involved: string;
  witnesses: string;
  previous_reports: string;
  help_requested: string[];
  evidence: Array<{
    id: string;
    fileType: string;
    addedAt: string;
    description: string;
    sha256: string;
  }>;
  safe_contact: string;
  risk_signals: Array<{ signal: string; quoted_words: string }>;
  includeRiskSignals: boolean;
  language: Language;
}

export interface ReportBuilderState {
  phase: ReportPhase;
  paused?: boolean;
  pausedFromPhase?: ReportPhase;
  pausedByDanger: boolean;
  currentFieldIndex: number;
  checklist: Record<ChecklistFieldKey, ChecklistItem>;
  evidence: EvidenceFileMeta[];
  draft: ReportDraft | null;
  confirmed: boolean;
}

export const REQUIRED_FIELDS: RequiredFieldKey[] = [
  'what_happened',
  'when',
  'where',
  'who',
  'help_wanted',
  'audience',
];

export const OPTIONAL_FIELDS: OptionalFieldKey[] = [
  'injuries',
  'children_involved',
  'witnesses',
  'previous_reports',
  'safe_contact',
];

export const ALL_REPORT_FIELDS: ChecklistFieldKey[] = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

interface QuestionCopy {
  en: string;
  am: string;
  required: boolean;
}

export const REPORT_QUESTIONS: Record<ChecklistFieldKey, QuestionCopy> = {
  what_happened: {
    required: true,
    en: 'In your own words, what happened? You do not need to share graphic details—just a short summary.',
    am: 'በራስዎ ቃል ምን እንደተፈጠረ በአጭሩ ሊነግሩኝ ይችላሉ? ዝርዝር ሁኔታዎችን መግለጽ አያስፈልግም።',
  },
  when: {
    required: true,
    en: 'When did this happen (an approximate date or whether it happened once or is ongoing)?',
    am: 'ይህ መቼ ተፈጠረ (ግምታዊ ቀን ወይም አንድ ጊዜ/በተደጋጋሚ የሚከሰት መሆኑን)?',
  },
  where: {
    required: true,
    en: 'Where did it happen in general terms (for example: home, workplace, school, or street)? Please do not enter your exact street address.',
    am: 'በአጠቃላይ የት ተፈጠረ (ለምሳሌ፡ ቤት፣ ስራ ቦታ፣ ትምህርት ቤት ወይም መንገድ)? እባክዎ ትክክለኛ የቤት አድራሻዎን አይጻፉ።',
  },
  who: {
    required: true,
    en: 'Who was involved (their relationship to you, such as partner, relative, boss, or stranger)? Names are optional and stay only on your device.',
    am: 'ማን ነበር የተሳተፈው (ከእርስዎ ጋር ያለው ግንኙነት—ባል/አጋር፣ ዘመድ፣ አለቃ ወይም የማያውቁት ሰው)? ስም መጥቀስ አማራጭ ሲሆን በመሳሪያዎ ላይ ብቻ ይቆያል።',
  },
  help_wanted: {
    required: true,
    en: 'What kind of help or outcome are you looking for (health care, legal advice, police report, counseling, safe housing, or just a written record)?',
    am: 'ምን አይነት እርዳታ ይፈልጋሉ (ህክምና፣ የህግ ምክር፣ የፖሊስ ሪፖርት፣ የምክር አገልግሎት፣ መጠለያ፣ ወይም የጽሁፍ መዝገብ ብቻ)?',
  },
  audience: {
    required: true,
    en: 'Who is this report for (yourself, a counselor, a clinic, a lawyer, a police desk, or an organization)?',
    am: 'ይህ ሪፖርት ለማን ነው (ለራስዎ፣ ለአማካሪ፣ ለክሊኒክ፣ ለጠበቃ፣ ለፖሊስ ወይም ለድርጅት)?',
  },
  injuries: {
    required: false,
    en: 'Optional: Were there any physical injuries (yes or no, to help with a health referral)? You can type "skip".',
    am: 'አማራጭ፡ የአካል ጉዳት ደርሷል (አዎ ወይም አይ)? "skip" ወይም "ዝለል" ማለት ይችላሉ።',
  },
  children_involved: {
    required: false,
    en: 'Optional: Are any children involved or at risk? You can type "skip" or "I don\'t remember".',
    am: 'አማራጭ፡ ልጆች ተሳትፈዋል ወይም አደጋ ላይ ናቸው? "ዝለል" ማለት ይችላሉ።',
  },
  witnesses: {
    required: false,
    en: 'Optional: Were there any witnesses? You can type "skip" or "I don\'t remember".',
    am: 'አማራጭ፡ ምስክሮች ነበሩ? "ዝለል" ወይም "አላስታውስም" ማለት ይችላሉ።',
  },
  previous_reports: {
    required: false,
    en: 'Optional: Have there been previous incidents or reports? You can type "skip".',
    am: 'አማራጭ፡ ከዚህ በፊት ተመሳሳይ ሁኔታ ወይም ሪፖርት ነበር? "ዝለል" ማለት ይችላሉ።',
  },
  safe_contact: {
    required: false,
    en: 'Optional: What is a safe contact method and safest time to reach you (if you plan to share with a responder)? You can type "skip".',
    am: 'አማራጭ፡ እርስዎን ለማግኘት ደህንነቱ የተጠበቀ መንገድ እና ሰዓት ምንድን ነው? "ዝለል" ማለት ይችላሉ።',
  },
};

export function createInitialReportState(): ReportBuilderState {
  const checklist = {} as Record<ChecklistFieldKey, ChecklistItem>;
  for (const key of ALL_REPORT_FIELDS) {
    checklist[key] = { value: '', status: 'missing' };
  }
  return {
    phase: 'idle',
    paused: false,
    pausedByDanger: false,
    currentFieldIndex: 0,
    checklist,
    evidence: [],
    draft: null,
    confirmed: false,
  };
}

export function getMissingRequiredFields(state: ReportBuilderState): RequiredFieldKey[] {
  return REQUIRED_FIELDS.filter((key) => state.checklist[key].status === 'missing');
}

export function getRequiredProgress(state: ReportBuilderState): {
  completed: number;
  total: number;
} {
  const completed = REQUIRED_FIELDS.filter(
    (key) => state.checklist[key].status !== 'missing',
  ).length;
  return { completed, total: REQUIRED_FIELDS.length };
}

export function isSkipCommand(text: string): boolean {
  return /^(skip|pass|don'?t remember|i don'?t remember|not sure|none|n\/a|ዝለል|አላስታውስም|እለፍ)$/i.test(
    text.trim(),
  );
}

export function isStopCommand(text: string): boolean {
  return /^(stop|pause|cancel|later|save for later|quit|አቁም|በኋላ)$/i.test(text.trim());
}

export function isCreateNowCommand(text: string): boolean {
  return /\b(just (?:create|make|prepare|finish|generate)|create (?:it|the report) now|make (?:it|the report) now|skip optional|finish now|done asking)\b|አሁን ፍጠር|ሪፖርቱን ፍጠር/i.test(
    text.trim(),
  );
}

export function isYesCommand(text: string): boolean {
  return /^(yes|yeah|yep|ok|okay|sure|start|continue|proceed|አዎ|እሺ|ጀምር|ቀጥል)\b/i.test(text.trim());
}

export function isNoCommand(text: string): boolean {
  return /^(no|nope|not now|skip|አይ|አይደለም)\b/i.test(text.trim());
}

export function isWithin72HoursText(whenText: string): boolean {
  return /\b(today|tonight|yesterday|last night|hours? ago|within 72|2 days ago|two days ago|this morning|ትናንት|ዛሬ)\b/i.test(
    whenText,
  );
}

export function getReportIntroMessage(language: Language): string {
  if (language === 'am') {
    return 'ይህ ሪፖርት የተፈጠረውን ነገር በራስዎ ቃል በተረጋጋ ሁኔታ ለመመዝገብ ይረዳዎታል። ውስጥ ምን እንደሚገባ እና ማን እንደሚያየው የሚወስኑት እርስዎ ብቻ ነዎት። ማንኛውንም ጥያቄ መዝለል ወይም በማንኛውም ጊዜ ማቆም ይችላሉ።\n\nእንጀምር? ("አዎ" ወይም "አይ" ይጻፉ)';
  }
  return 'This guided report helps you record what happened in your own words. You decide what goes into it and who sees it, you can skip any question, and you can stop or save a draft at any time.\n\nWould you like to start? (Reply "yes" to begin or "not now" to keep talking.)';
}

export function getQuestionPrompt(key: ChecklistFieldKey, language: Language): string {
  return language === 'am' ? REPORT_QUESTIONS[key].am : REPORT_QUESTIONS[key].en;
}

export function buildCompletenessSummary(state: ReportBuilderState, language: Language): string {
  const missingReq = getMissingRequiredFields(state);
  const providedLabels = REQUIRED_FIELDS.filter((k) => state.checklist[k].status === 'provided');
  if (language === 'am') {
    const missingText =
      missingReq.length > 0
        ? `የጎደሉ አስፈላጊ መረጃዎች: ${missingReq.join(', ')}።`
        : 'ሁሉም አስፈላጊ መረጃዎች ተሞልተዋል።';
    return `እስካሁን ${providedLabels.length} ከ${REQUIRED_FIELDS.length} አስፈላጊ ነጥቦች እና ${state.evidence.length} ፋይሎች አሉን። ${missingText}`;
  }
  const missingText =
    missingReq.length > 0
      ? `Still missing required items: ${missingReq.map((k) => k.replace('_', ' ')).join(', ')}.`
      : 'All 6 required items are ready.';
  return `So far we have ${providedLabels.length} of ${REQUIRED_FIELDS.length} required items and ${state.evidence.length} evidence file(s). ${missingText}`;
}

export function toRedactedChecklistPayload(state: ReportBuilderState) {
  const redact = (key: ChecklistFieldKey): string => {
    const item = state.checklist[key];
    if (item.status !== 'provided' || !item.value.trim()) return 'not provided';
    return analyzeMessage(item.value).redactedText;
  };
  return {
    what_happened: redact('what_happened'),
    when: redact('when'),
    where: redact('where'),
    who: redact('who'),
    help_wanted: redact('help_wanted'),
    audience: redact('audience'),
    injuries: redact('injuries'),
    children_involved: redact('children_involved'),
    witnesses: redact('witnesses'),
    previous_reports: redact('previous_reports'),
    safe_contact: redact('safe_contact'),
  };
}

export function buildLocalReportDraft(state: ReportBuilderState, language: Language): ReportDraft {
  const val = (key: ChecklistFieldKey): string => {
    const item = state.checklist[key];
    return item.status === 'provided' && item.value.trim() ? item.value.trim() : 'not provided';
  };
  const desc = val('what_happened');
  const when = val('when');
  const where = val('where');
  const who = val('who');
  const helpWanted = val('help_wanted');
  const audience = val('audience');
  const isAm = language === 'am';

  const analysis = analyzeMessage(desc, { languageHint: language });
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

  return {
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
    injuries_reported: val('injuries'),
    children_involved: val('children_involved'),
    witnesses: val('witnesses'),
    previous_reports: val('previous_reports'),
    help_requested: helpList,
    evidence: state.evidence.map((e) => ({
      id: e.id,
      fileType: e.mimeType,
      addedAt: e.addedAt,
      description: e.description || 'Supporting file',
      sha256: e.sha256,
    })),
    safe_contact: val('safe_contact'),
    risk_signals: riskSignals,
    includeRiskSignals: riskSignals.length > 0,
    language,
  };
}

export function formatReportPlainText(draft: ReportDraft): string {
  const lines = [
    draft.title.toUpperCase(),
    '',
    `Cover Note: ${draft.cover_note}`,
    `Summary: ${draft.summary}`,
    '',
    'Incident Details:',
    `- Date / Timing: ${draft.incident.date}`,
    `- General Location: ${draft.incident.location_general}`,
    `- Frequency: ${draft.incident.frequency}`,
    `- Relationship Involved: ${draft.parties.relationship}`,
    `- Injuries Reported: ${draft.injuries_reported}`,
    `- Children Involved: ${draft.children_involved}`,
    `- Witnesses: ${draft.witnesses}`,
    `- Previous Reports: ${draft.previous_reports}`,
    `- Help Requested: ${draft.help_requested.join(', ')}`,
    `- Safe Contact: ${draft.safe_contact}`,
  ];

  if (draft.evidence.length > 0) {
    lines.push('', 'Evidence Vault References (files stay encrypted on device):');
    for (const ev of draft.evidence) {
      lines.push(`- ${ev.fileType} (${ev.addedAt}) — ${ev.description} [SHA-256: ${ev.sha256}]`);
    }
  }

  if (draft.includeRiskSignals && draft.risk_signals.length > 0) {
    lines.push('', 'Risk Signals (quoted from survivor):');
    for (const rs of draft.risk_signals) {
      lines.push(`- ${rs.signal}: "${rs.quoted_words}"`);
    }
  }

  return lines.join('\n');
}
