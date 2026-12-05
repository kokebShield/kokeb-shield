import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AudioManifestItem, Language, PictureCard } from '../packages/shared/src/index.js';

interface PronunciationMap {
  numbers: Record<string, Partial<Record<Language, string>>>;
  digits: Partial<Record<Language, Record<string, string>>>;
}

interface SegmentSpec {
  cardId: string;
  segmentId: string;
  fieldLabel: string;
  lang: Language;
  english: string;
  text: string;
  isPriority: boolean;
  reviewStatus: 'draft' | 'reviewed';
}

const PRIORITY_CARD_IDS = [
  'card-danger-now',
  'card-need-doctor',
  'card-legal-help',
  'card-safe-place',
  'card-hotlines',
];

const root = process.cwd();
const contentDir = join(root, 'packages', 'content');
const backendAudioDir = join(root, 'backend', 'public', 'audio');
const webAudioDir = join(root, 'frontend', 'web', 'public', 'audio');
const docsDir = join(root, 'docs');

const cards = JSON.parse(
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(join(contentDir, 'picture-cards.json'), 'utf8'),
) as PictureCard[];

const pronunciation = JSON.parse(
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(join(contentDir, 'pronunciation.json'), 'utf8'),
) as PronunciationMap;

const existingManifestPath = join(contentDir, 'audio-manifest.json');
const existingManifest = existsSync(existingManifestPath)
  ? (JSON.parse(readFileSync(existingManifestPath, 'utf8')) as AudioManifestItem[])
  : [];

function csvEscape(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function applyPronunciation(text: string, lang: Language): string {
  let out = text;
  // Expand known verified numbers first (e.g. +251 11 550 8394, 7711, 991)
  const orderedNumbers = Object.keys(pronunciation.numbers).sort((a, b) => b.length - a.length);
  for (const num of orderedNumbers) {
    const entry = pronunciation.numbers[num];
    const spoken = entry?.[lang] ?? entry?.en;
    if (spoken && out.includes(num)) {
      out = out.split(num).join(spoken);
    }
  }
  // Expand any remaining standalone phone numbers (3+ digits or + prefix) digit-by-digit without breaking 2-digit counts like "72 hours"
  const digitMap = pronunciation.digits[lang] ?? pronunciation.digits.en ?? {};
  out = out.replace(/(\+\d[\d\s-]{2,}\d|\b\d{3,}\b)/g, (match) =>
    match
      .split('')
      .map((ch) => digitMap[ch] ?? (ch === ' ' || ch === '-' ? '' : ch))
      .filter(Boolean)
      .join(' '),
  );
  return out;
}

function buildMockBeepMp3(seed: number): Buffer {
  // Valid MPEG-1 Layer III 128kbps 44.1kHz frames (~1.04s total, non-zero payload so audio:check recognizes non-silent tone)
  const header = Buffer.from([0xff, 0xfb, 0x90, 0xc4]);
  const frameSize = 417;
  const frameCount = 40;
  const frames: Buffer[] = [];
  for (let i = 0; i < frameCount; i++) {
    const frame = Buffer.alloc(frameSize);
    header.copy(frame, 0);
    for (let j = 4; j < frameSize; j++) {
      frame[j] = ((i * 17 + j * 13 + seed) % 210) + 21;
    }
    frames.push(frame);
  }
  return Buffer.concat(frames);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithProvider(
  spokenText: string,
  lang: Language,
  seed: number,
): Promise<{ status: 'ok'; buffer: Buffer } | { status: 'manual'; reason: string }> {
  const provider = (process.env.TTS_PROVIDER ?? 'manual').toLowerCase();
  const apiKey = process.env.TTS_API_KEY ?? '';
  const baseUrl = process.env.TTS_BASE_URL ?? '';
  const supportedRaw = process.env.TTS_SUPPORTED_LANGS ?? 'am,om,ti,en';
  const supportedLangs = supportedRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (provider === 'mock') {
    return { status: 'ok', buffer: buildMockBeepMp3(seed) };
  }

  if (provider === 'manual' || !apiKey || !baseUrl) {
    return {
      status: 'manual',
      reason:
        provider === 'manual'
          ? 'TTS_PROVIDER=manual'
          : 'Missing TTS_API_KEY or TTS_BASE_URL environment variable',
    };
  }

  if (!supportedLangs.includes(lang)) {
    return { status: 'manual', reason: `Language "${lang}" not supported by provider` };
  }

  // Live HTTP provider with retry
  let lastError = 'Unknown TTS error';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ text: spokenText, language: lang, format: 'mp3' }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const arr = await res.arrayBuffer();
      return { status: 'ok', buffer: Buffer.from(arr) };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < 2) await sleep(400 * attempt);
    }
  }
  return { status: 'manual', reason: `Provider failed after retries: ${lastError}` };
}

function collectSegments(
  targetLangs: Language[],
  targetCardIds: Set<string> | null,
): SegmentSpec[] {
  const orderedCards = [
    ...cards.filter((c) => PRIORITY_CARD_IDS.includes(c.id)),
    ...cards.filter((c) => !PRIORITY_CARD_IDS.includes(c.id)),
  ];

  const out: SegmentSpec[] = [];
  for (const card of orderedCards) {
    if (targetCardIds && !targetCardIds.has(card.id)) continue;
    const isPriority = PRIORITY_CARD_IDS.includes(card.id);
    for (const lang of targetLangs) {
      out.push({
        cardId: card.id,
        segmentId: 'title',
        fieldLabel: 'title',
        lang,
        english: card.title.en,
        text: card.title[lang],
        isPriority,
        reviewStatus: card.reviewStatus[lang],
      });
      out.push({
        cardId: card.id,
        segmentId: 'summary',
        fieldLabel: 'summary',
        lang,
        english: card.body.en,
        text: card.body[lang],
        isPriority,
        reviewStatus: card.reviewStatus[lang],
      });
      (card.steps ?? []).forEach((step, idx) => {
        out.push({
          cardId: card.id,
          segmentId: `step-${idx + 1}`,
          fieldLabel: `step-${idx + 1}`,
          lang,
          english: step.text.en,
          text: step.text[lang],
          isPriority,
          reviewStatus: card.reviewStatus[lang],
        });
      });
      if (card.closing) {
        out.push({
          cardId: card.id,
          segmentId: 'closing',
          fieldLabel: 'closing',
          lang,
          english: card.closing.en,
          text: card.closing[lang],
          isPriority,
          reviewStatus: card.reviewStatus[lang],
        });
      }
    }
  }
  return out;
}

function writeTranslationReviewCsv(): void {
  const allSegments = collectSegments(['am', 'om', 'ti'], null);
  const rows = [
    'cardId,field,language,english,translation,reviewer,status',
    ...allSegments.map((s) =>
      [
        s.cardId,
        s.fieldLabel,
        s.lang,
        s.english,
        s.text,
        '',
        s.isPriority ? `${s.reviewStatus} [PRIORITY REVIEW]` : s.reviewStatus,
      ]
        .map(csvEscape)
        .join(','),
    ),
  ];
  mkdirSync(docsDir, { recursive: true });
  writeFileSync(join(docsDir, 'translation-review-sheet.csv'), `${rows.join('\n')}\n`, 'utf8');
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const langsArgIdx = args.indexOf('--langs');
  const cardsArgIdx = args.indexOf('--cards');

  const requestedLangs =
    langsArgIdx >= 0 && args[langsArgIdx + 1]
      ? (args[langsArgIdx + 1]!.split(',').map((s) => s.trim()) as Language[])
      : (['am', 'om', 'ti'] as Language[]);

  const cardFilter =
    cardsArgIdx >= 0 && args[cardsArgIdx + 1]
      ? new Set(args[cardsArgIdx + 1]!.split(',').map((s) => s.trim()))
      : null;

  writeTranslationReviewCsv();

  const segments = collectSegments(['am', 'om', 'ti'], cardFilter);
  const manualRows: string[] = ['fileName,cardId,segmentId,lang,priority,spokenText'];
  const manualMdLines: string[] = [
    '# Audio Script Sheet (Manual TTS / Studio Recording)',
    '',
    'Phone numbers are pre-expanded digit-by-digit using `packages/content/pronunciation.json`.',
    '',
    '| File Name | Lang | Priority | Spoken Text |',
    '| --- | --- | --- | --- |',
  ];

  const manifestMap = new Map<string, AudioManifestItem>();
  for (const item of existingManifest) {
    manifestMap.set(`${item.cardId}:${item.segmentId ?? 'summary'}:${item.lang}`, item);
  }

  let generatedCount = 0;
  let skippedPlaceholder = 0;
  const manualFallbackLangs = new Set<string>();
  const failedItems: string[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (!requestedLangs.includes(seg.lang)) continue;

    const relFile = `${seg.lang}/${seg.cardId}_${seg.segmentId}_${seg.lang}.mp3`;
    const isPlaceholder = !seg.text.trim() || seg.text.startsWith('[DRAFT');
    if (isPlaceholder) {
      skippedPlaceholder += 1;
      continue;
    }

    const spokenText = applyPronunciation(seg.text, seg.lang);
    manualRows.push(
      [
        relFile,
        seg.cardId,
        seg.segmentId,
        seg.lang,
        seg.isPriority ? 'FIRST' : 'normal',
        spokenText,
      ]
        .map(csvEscape)
        .join(','),
    );
    manualMdLines.push(
      `| \`${relFile}\` | ${seg.lang} | ${seg.isPriority ? 'PRIORITY' : 'standard'} | ${spokenText.replace(/\|/g, '/')} |`,
    );

    const res = await generateWithProvider(spokenText, seg.lang, i + 1);
    if (res.status === 'manual') {
      manualFallbackLangs.add(`${seg.lang} (${res.reason})`);
      failedItems.push(`${relFile}: ${res.reason}`);
      continue;
    }

    if (res.buffer.byteLength > 500_000) {
      failedItems.push(`${relFile}: output exceeded 20s/500KB safety cap`);
      continue;
    }

    for (const baseDir of [backendAudioDir, webAudioDir]) {
      const targetDir = join(baseDir, seg.lang);
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      mkdirSync(targetDir, { recursive: true });
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      writeFileSync(join(baseDir, relFile), res.buffer);
    }

    const approxSec = Math.min(
      19,
      Math.max(2, Math.round(spokenText.split(/\s+/).filter(Boolean).length * 0.55)),
    );
    const key = `${seg.cardId}:${seg.segmentId}:${seg.lang}`;
    manifestMap.set(key, {
      cardId: seg.cardId,
      segmentId: seg.segmentId,
      lang: seg.lang,
      file: relFile,
      durationSec: approxSec,
      transcript: seg.text,
      source: 'tts',
      reviewStatus: 'draft',
    });
    generatedCount += 1;
  }

  writeFileSync(join(docsDir, 'audio-script-sheet.csv'), `${manualRows.join('\n')}\n`, 'utf8');
  writeFileSync(join(docsDir, 'audio-script-sheet.md'), `${manualMdLines.join('\n')}\n`, 'utf8');
  writeFileSync(
    existingManifestPath,
    `${JSON.stringify(Array.from(manifestMap.values()), null, 2)}\n`,
    'utf8',
  );

  console.log('--- Voice Generation Report ---');
  console.log(`Provider mode: ${process.env.TTS_PROVIDER ?? 'manual'}`);
  console.log(`Generated MP3 segments: ${generatedCount}`);
  console.log(`Skipped draft/untranslated placeholders: ${skippedPlaceholder}`);
  console.log(
    `Manual sheet written: docs/audio-script-sheet.csv, docs/audio-script-sheet.md, docs/translation-review-sheet.csv`,
  );
  if (manualFallbackLangs.size > 0) {
    console.log('Manual fallback triggered for:', Array.from(manualFallbackLangs).join('; '));
  }
  if (failedItems.length > 0) {
    console.log('Items requiring manual recording or retry:');
    for (const item of failedItems.slice(0, 12)) {
      console.log(`  - ${item}`);
    }
  }
}

void main();
