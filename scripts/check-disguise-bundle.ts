// OWNER: Elsa & Sosi | TASK: B2 / B8
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const distDir = join(process.cwd(), 'frontend', 'web', 'dist');
const assetsDir = join(distDir, 'assets');
const forbidden =
  /violence|abuse|gbv|survivor|rape|shelter|assault|safe\s*path|safepath|\/api\/v1|createPassport/i;

if (!existsSync(assetsDir)) {
  console.error('Build first: frontend/web/dist is missing');
  process.exit(1);
}

const entries = readdirSync(assetsDir).filter((file) => /^e-.*\.js$/.test(file));
if (entries.length !== 1) {
  console.error('Expected exactly one neutral entry bundle');
  process.exit(1);
}

// eslint-disable-next-line security/detect-non-literal-fs-filename
const entry = readFileSync(join(assetsDir, entries[0]!), 'utf8');
if (forbidden.test(entry)) {
  console.error('Sensitive term or protected API string found in neutral entry bundle');
  process.exit(1);
}

const htmlPath = join(distDir, 'index.html');
if (existsSync(htmlPath)) {
  const html = readFileSync(htmlPath, 'utf8');
  if (forbidden.test(html)) {
    console.error('Sensitive term found in index.html');
    process.exit(1);
  }
}

const urls = entry.match(/https?:\/\/[^\s"'`)]+/g) ?? [];
const allowedPrefixes = ['https://react.dev/errors/', 'http://www.w3.org/'];
const unexpectedUrls = urls.filter(
  (url) => !allowedPrefixes.some((prefix) => url.startsWith(prefix)),
);
if (unexpectedUrls.length > 0) {
  console.error(`Unexpected URL(s) in neutral entry bundle: ${unexpectedUrls.join(', ')}`);
  process.exit(1);
}

console.log('Neutral entry bundle passed disguise check');
