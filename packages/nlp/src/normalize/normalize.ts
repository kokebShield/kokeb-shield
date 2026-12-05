import type { Language, Script } from '@safe-path/shared';

export interface NormalizedText {
  normalized: string;
  tokens: string[];
  script: Script;
  language: Language;
}

const ETHIOPIC_CHAR_RE = /[\u1200-\u137F]/;
const LATIN_CHAR_RE = /[A-Za-z0-9']/;
const ETHIOPIC_PUNCT_RE = /[\u1360-\u1368]/g;
const QUBEE_APOSTROPHE_RE = /[’‘ʼ`´]/g;

/**
 * Fold Ge'ez homophone series across all 7 orders to canonical series:
 * - ሀ/ሐ/ኀ -> ሀ (verify with a native speaker)
 * - ሰ/ሠ -> ሰ (verify with a native speaker)
 * - አ/ዐ -> አ (verify with a native speaker)
 * - ጸ/ፀ -> ጸ (verify with a native speaker)
 */
export function foldGeezHomophones(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    // ሐ..ሖ (0x1210..0x1216) -> ሀ..ሆ (0x1200..0x1206) — verify with a native speaker
    if (code >= 0x1210 && code <= 0x1216) {
      out += String.fromCharCode(0x1200 + (code - 0x1210));
      // ኀ..ኆ (0x1280..0x1286) -> ሀ..ሆ (0x1200..0x1206) — verify with a native speaker
    } else if (code >= 0x1280 && code <= 0x1286) {
      out += String.fromCharCode(0x1200 + (code - 0x1280));
      // ሠ..ሦ (0x1220..0x1226) -> ሰ..ሶ (0x1230..0x1236) — verify with a native speaker
    } else if (code >= 0x1220 && code <= 0x1226) {
      out += String.fromCharCode(0x1230 + (code - 0x1220));
      // ዐ..ዖ (0x12d0..0x12d6) -> አ..ኦ (0x12a0..0x12a6) — verify with a native speaker
    } else if (code >= 0x12d0 && code <= 0x12d6) {
      out += String.fromCharCode(0x12a0 + (code - 0x12d0));
      // ፀ..ፆ (0x1340..0x1346) -> ጸ..ጾ (0x1338..0x133e) — verify with a native speaker
    } else if (code >= 0x1340 && code <= 0x1346) {
      out += String.fromCharCode(0x1338 + (code - 0x1340));
    } else {
      out += ch;
    }
  }
  return out;
}

export function normalizeQubeeApostrophes(input: string): string {
  return input.replace(QUBEE_APOSTROPHE_RE, "'").replace(/'{2,}/g, "'");
}

export function stripEthiopicPunctuation(input: string): string {
  return input.replace(ETHIOPIC_PUNCT_RE, ' ');
}

/**
 * Split mixed-script tokens at Ethiopic <-> Latin script boundaries.
 */
export function splitMixedScriptTokens(tokens: string[]): string[] {
  const result: string[] = [];
  for (const token of tokens) {
    if (!token) continue;
    let current = '';
    let prevKind: 'eth' | 'lat' | 'other' | null = null;

    for (const ch of token) {
      const kind: 'eth' | 'lat' | 'other' = ETHIOPIC_CHAR_RE.test(ch)
        ? 'eth'
        : LATIN_CHAR_RE.test(ch)
          ? 'lat'
          : 'other';

      if (prevKind !== null && kind !== prevKind && kind !== 'other') {
        if (current) result.push(current);
        current = ch;
      } else {
        current += ch;
      }
      if (kind !== 'other') {
        prevKind = kind;
      }
    }
    if (current) {
      result.push(current);
    }
  }
  return result;
}

/**
 * Normalize common Latin-letter Amharic spelling variants (verify with a native speaker).
 */
export function normalizeLatinVariants(token: string): string {
  return token
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/([aeiou])\1+/g, '$1')
    .replace(/([bcdfghjklmnpqrstvwxyz])\1+/g, '$1');
}

/**
 * Bounded Levenshtein edit distance for fuzzy matching Latin-letter transliterations.
 */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j] ?? 0;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min((dp[j] ?? 0) + 1, (dp[j - 1] ?? 0) + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n] ?? 0;
}

export function fuzzyMatchToken(
  token: string,
  candidates: string[],
  maxDistance = 1,
): string | null {
  const normToken = normalizeLatinVariants(token);
  let best: string | null = null;
  let bestDist = maxDistance + 1;

  for (const candidate of candidates) {
    const normCand = normalizeLatinVariants(candidate);
    if (normToken === normCand) {
      return candidate;
    }
    if (Math.abs(normToken.length - normCand.length) > maxDistance) {
      continue;
    }
    const dist = editDistance(normToken, normCand);
    if (dist <= maxDistance && dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

export function detectScript(text: string): Script {
  let hasEthiopic = false;
  let hasLatin = false;
  for (const ch of text) {
    if (ETHIOPIC_CHAR_RE.test(ch)) hasEthiopic = true;
    else if (/[A-Za-z]/.test(ch)) hasLatin = true;
    if (hasEthiopic && hasLatin) return 'mixed';
  }
  return hasEthiopic ? 'geez' : 'latin';
}

export function detectLanguage(text: string, script: Script, hint?: Language): Language {
  if (hint) return hint;
  // Without reviewed Amharic/Tigrinya/Afaan Oromoo dictionaries, fall back safely to 'en'
  // when script is latin, or 'am' only when pure Ge'ez script is detected (verify with a native speaker).
  if (script === 'geez') {
    return 'am';
  }
  if (!/[A-Za-z]/.test(text)) {
    return 'en';
  }
  return 'en';
}

export function normalizeText(input: string, hint?: Language): NormalizedText {
  const step1 = normalizeQubeeApostrophes(input);
  const step2 = stripEthiopicPunctuation(step1);
  const step3 = foldGeezHomophones(step2);
  const cleaned = step3
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  const rawTokens = cleaned ? cleaned.split(' ') : [];
  const tokens = splitMixedScriptTokens(rawTokens);
  const script = detectScript(step3);
  const language = detectLanguage(cleaned, script, hint);

  return {
    normalized: tokens.join(' '),
    tokens,
    script,
    language,
  };
}
