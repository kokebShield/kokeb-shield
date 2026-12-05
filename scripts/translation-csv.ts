import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportLocaleCsv, importLocaleCsv } from '../packages/content/src/csv.js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const localesRoot = join(repoRoot, 'packages', 'content', 'locales');
const VALID_LOCALES = new Set(['en', 'am', 'om', 'ti']);

const [, , mode, locale, csvArg] = process.argv;

if (!mode || !locale || !VALID_LOCALES.has(locale)) {
  console.error('Usage:');
  console.error('  tsx scripts/translation-csv.ts export <en|am|om|ti>');
  console.error('  tsx scripts/translation-csv.ts import <en|am|om|ti> <path-to-csv>');
  process.exit(1);
}

const enPath = join(localesRoot, 'en', 'ui.json');
// eslint-disable-next-line security/detect-non-literal-fs-filename
const enLocale = JSON.parse(readFileSync(enPath, 'utf8')) as Record<string, unknown>;
const targetPath = join(localesRoot, locale, 'ui.json');

if (mode === 'export') {
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const targetLocale = JSON.parse(readFileSync(targetPath, 'utf8')) as Record<string, unknown>;
  process.stdout.write(exportLocaleCsv(enLocale, { targetLocale }));
} else if (mode === 'import') {
  if (!csvArg) {
    console.error('Missing <path-to-csv> argument for import.');
    process.exit(1);
  }
  const csvPath = resolve(csvArg);
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const csvText = readFileSync(csvPath, 'utf8');
  const imported = importLocaleCsv(csvText);
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  writeFileSync(targetPath, `${JSON.stringify(imported, null, 2)}\n`, 'utf8');
  console.log(`Imported ${csvPath} -> ${targetPath}`);
} else {
  console.error(`Unknown mode "${mode}". Use "export" or "import".`);
  process.exit(1);
}
