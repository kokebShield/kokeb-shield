import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AudioManifestItemSchema,
  PictureCardSchema,
  PictureOptionSchema,
} from '../packages/shared/src/index.js';

const root = process.cwd();
const contentDir = join(root, 'packages', 'content');
const audioDir = join(root, 'backend', 'public', 'audio');

// eslint-disable-next-line security/detect-non-literal-fs-filename
const optionsRaw = JSON.parse(
  readFileSync(join(contentDir, 'picture-options.json'), 'utf8'),
) as unknown[];
// eslint-disable-next-line security/detect-non-literal-fs-filename
const cardsRaw = JSON.parse(
  readFileSync(join(contentDir, 'picture-cards.json'), 'utf8'),
) as unknown[];
// eslint-disable-next-line security/detect-non-literal-fs-filename
const manifestRaw = JSON.parse(
  readFileSync(join(contentDir, 'audio-manifest.json'), 'utf8'),
) as unknown[];

const errors: string[] = [];
const warnings: string[] = [];

const cardsById = new Set<string>();
for (const raw of cardsRaw) {
  const parsed = PictureCardSchema.safeParse(raw);
  if (!parsed.success) {
    errors.push(`Invalid card: ${parsed.error.message}`);
    continue;
  }
  const card = parsed.data;
  cardsById.add(card.id);
  for (const lang of ['am', 'om', 'ti', 'en'] as const) {
    if (card.reviewStatus[lang] === 'draft') {
      warnings.push(`Draft translation: ${card.id} [${lang}]`);
    }
  }
}

for (const raw of optionsRaw) {
  const parsed = PictureOptionSchema.safeParse(raw);
  if (!parsed.success) {
    errors.push(`Invalid picture option: ${parsed.error.message}`);
    continue;
  }
  if (!cardsById.has(parsed.data.targetCardId)) {
    errors.push(
      `Picture option ${parsed.data.id} points to missing card ${parsed.data.targetCardId}`,
    );
  }
}

for (const raw of manifestRaw) {
  const parsed = AudioManifestItemSchema.safeParse(raw);
  if (!parsed.success) {
    errors.push(`Invalid audio manifest entry: ${parsed.error.message}`);
    continue;
  }
  const item = parsed.data;
  if (!cardsById.has(item.cardId)) {
    errors.push(`Audio manifest references missing card: ${item.cardId}`);
  }
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!existsSync(join(audioDir, item.file))) {
    errors.push(`Missing audio file in backend/public/audio: ${item.file}`);
  }
  if (item.reviewStatus === 'draft') {
    warnings.push(`Draft audio recording: ${item.file}`);
  }
}

if (errors.length > 0) {
  console.error('Picture/Audio validation failed:\n' + errors.join('\n'));
  process.exit(1);
}

console.log(
  `Picture/Audio validation passed (${optionsRaw.length} options, ${cardsRaw.length} cards, ${manifestRaw.length} audio items, ${warnings.length} draft notices).`,
);
