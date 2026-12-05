import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { AudioManifestItem, Language, PictureCard } from '../packages/shared/src/index.js';

const root = process.cwd();
const contentDir = join(root, 'packages', 'content');
const backendAudioDir = join(root, 'backend', 'public', 'audio');

const cards = JSON.parse(
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(join(contentDir, 'picture-cards.json'), 'utf8'),
) as PictureCard[];

const manifest = JSON.parse(
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(join(contentDir, 'audio-manifest.json'), 'utf8'),
) as AudioManifestItem[];

const args = process.argv.slice(2);
const strictMode = args.includes('--strict');
const langsArgIdx = args.indexOf('--langs');
const checkLangs: Language[] =
  langsArgIdx >= 0 && args[langsArgIdx + 1]
    ? (args[langsArgIdx + 1]!.split(',').map((s) => s.trim()) as Language[])
    : ['am', 'om', 'ti', 'en'];

function isMostlySilentMp3(buf: Buffer): boolean {
  if (buf.length < 200) return true;
  let zeroCount = 0;
  for (let i = 4; i < buf.length; i++) {
    if (buf[i] === 0) zeroCount++;
  }
  return zeroCount / (buf.length - 4) > 0.85;
}

const manifestByFile = new Map<string, AudioManifestItem>();
for (const item of manifest) {
  manifestByFile.set(item.file, item);
}

const missingTranslated: string[] = [];
const pendingTranslation: string[] = [];
const tooSmall: string[] = [];
const tooLarge: string[] = [];
const silentFiles: string[] = [];
let okCount = 0;

for (const card of cards) {
  for (const lang of checkLangs) {
    const isUntranslated = card.title[lang].startsWith('[DRAFT');
    if (lang === 'en') {
      const enFile = card.audio?.en;
      if (enFile) {
        const full = join(backendAudioDir, enFile);
        if (!existsSync(full)) {
          missingTranslated.push(enFile);
        } else {
          // eslint-disable-next-line security/detect-non-literal-fs-filename
          const size = statSync(full).size;
          if (size < 400) tooSmall.push(`${enFile} (${size}B)`);
          else if (size > 500_000) tooLarge.push(`${enFile} (${size}B)`);
          else okCount++;
        }
      }
      continue;
    }

    const segmentIds = ['title', 'summary'];
    (card.steps ?? []).forEach((_, idx) => segmentIds.push(`step-${idx + 1}`));
    if (card.closing) segmentIds.push('closing');

    for (const segId of segmentIds) {
      const relFile = `${lang}/${card.id}_${segId}_${lang}.mp3`;
      const fullPath = join(backendAudioDir, relFile);
      if (!existsSync(fullPath)) {
        if (isUntranslated) {
          pendingTranslation.push(relFile);
        } else {
          missingTranslated.push(relFile);
        }
        continue;
      }

      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const size = statSync(fullPath).size;
      const meta = manifestByFile.get(relFile);
      if (size < 400) {
        tooSmall.push(`${relFile} (${size} bytes)`);
        continue;
      }
      if (size > 500_000 || (meta && meta.durationSec > 20)) {
        tooLarge.push(`${relFile} (${size} bytes, ${meta?.durationSec ?? '?'}s)`);
        continue;
      }
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const buf = readFileSync(fullPath);
      if (isMostlySilentMp3(buf)) {
        silentFiles.push(relFile);
        continue;
      }
      okCount++;
    }
  }
}

console.log('=== Audio Check Report ===');
console.log(`Checked languages: ${checkLangs.join(', ')}`);
console.log(`Valid audio segments: ${okCount}`);
console.log(`Missing (translated segments without MP3): ${missingTranslated.length}`);
for (const f of missingTranslated.slice(0, 15)) console.log(`  [MISSING] ${f}`);
console.log(`Pending translation (not yet drafted): ${pendingTranslation.length}`);
console.log(`Too small (<400B): ${tooSmall.length}`);
for (const f of tooSmall) console.log(`  [TOO SMALL] ${f}`);
console.log(`Too large (>20s / >500KB): ${tooLarge.length}`);
for (const f of tooLarge) console.log(`  [TOO LARGE] ${f}`);
console.log(`Silent / placeholder-only MP3: ${silentFiles.length}`);
for (const f of silentFiles.slice(0, 15)) console.log(`  [SILENT] ${f}`);

if (tooSmall.length > 0 || tooLarge.length > 0 || missingTranslated.length > 0) {
  console.error('Audio check failed: missing, oversized, or undersized translated clips found.');
  process.exit(1);
}
if (strictMode && pendingTranslation.length > 0) {
  console.error('Strict audio check failed: untranslated segments still pending.');
  process.exit(1);
}
