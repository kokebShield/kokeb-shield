import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

interface ManifestRow {
  cardId: string;
  lang: string;
  file: string;
}

// Minimal valid MPEG-1 Layer 3 silent frame (~26ms) repeated for a small valid MP3 placeholder
const SILENT_MP3_FRAME = Buffer.from(
  'fffb90640000000000000000000000000000000000000000000000000000000000000000',
  'hex',
);
const SILENT_MP3_BYTES = Buffer.concat(Array.from({ length: 12 }, () => SILENT_MP3_FRAME));

const root = process.cwd();
const manifestPath = join(root, 'packages', 'content', 'audio-manifest.json');
// eslint-disable-next-line security/detect-non-literal-fs-filename
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestRow[];

const targets = [
  join(root, 'backend', 'public', 'audio'),
  join(root, 'frontend', 'web', 'public', 'audio'),
];

for (const baseDir of targets) {
  for (const item of manifest) {
    const outPath = join(baseDir, item.file);
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    mkdirSync(dirname(outPath), { recursive: true });
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    writeFileSync(outPath, SILENT_MP3_BYTES);
  }
}

console.log(
  `Generated ${manifest.length} silent placeholder MP3 files in backend/public/audio and frontend/web/public/audio.`,
);
