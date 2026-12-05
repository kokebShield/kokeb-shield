// OWNER: Sosi & Elsa | TASK: C2 / B8
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const roots = ['frontend', 'packages', 'backend'];
const ignored = new Set(['node_modules', 'dist', 'coverage', '.git']);
const hexPattern = /#[0-9a-f]{6}\b/gi;

function hueAndSaturation(hex: string): { hue: number; saturation: number } {
  const channels = [0, 2, 4].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  );
  const [red, green, blue] = channels;
  const max = Math.max(red!, green!, blue!);
  const min = Math.min(red!, green!, blue!);
  const delta = max - min;
  const saturation = max === 0 ? 0 : delta / max;
  let hue = 0;
  if (delta !== 0) {
    if (max === red) hue = 60 * (((green! - blue!) / delta) % 6);
    else if (max === green) hue = 60 * ((blue! - red!) / delta + 2);
    else hue = 60 * ((red! - green!) / delta + 4);
  }
  return { hue: hue < 0 ? hue + 360 : hue, saturation };
}

function filesUnder(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return [];
    const fullPath = join(path, entry.name);
    return entry.isDirectory()
      ? filesUnder(fullPath)
      : /\.(css|ts|tsx|js|jsx|html)$/.test(entry.name)
        ? [fullPath]
        : [];
  });
}

const violations: string[] = [];
for (const root of roots) {
  if (!statSync(root, { throwIfNoEntry: false })) continue;
  for (const file of filesUnder(root)) {
    const source = readFileSync(file, 'utf8');
    for (const hex of source.match(hexPattern) ?? []) {
      const { hue, saturation } = hueAndSaturation(hex.slice(1));
      if (hue >= 255 && hue <= 345 && saturation > 0.1)
        violations.push(`${relative(process.cwd(), file)}: ${hex}`);
    }
  }
}
if (violations.length) {
  console.error(`Forbidden palette colours found:\n${violations.join('\n')}`);
  process.exit(1);
}
console.log('Palette check passed');
