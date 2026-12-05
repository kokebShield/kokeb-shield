import { describe, expect, it } from 'vitest';
import { classifyMessage } from './classify/classify.js';
import { checkDanger } from './danger/danger.js';
import {
  getActiveDangerEntries,
  getActiveEuphemismEntries,
  getActiveSlangEntries,
} from './dictionary/dictionary.js';
import { analyzeMessage } from './index.js';
import {
  foldGeezHomophones,
  fuzzyMatchToken,
  normalizeQubeeApostrophes,
  normalizeText,
  splitMixedScriptTokens,
  stripEthiopicPunctuation,
} from './normalize/normalize.js';
import { redactPII } from './redact/redact.js';

describe('@safe-path/nlp normalize', () => {
  it('folds Ge-ez homophone series (ሀ/ሐ/ኀ, ሰ/ሠ, አ/ዐ, ጸ/ፀ)', () => {
    expect(foldGeezHomophones('ሐኀሠዐፀ')).toBe('ሀሀሰአጸ');
    expect(foldGeezHomophones('ሒኂሢዒጺ')).toBe('ሂሂሲኢጺ');
  });

  it('strips Ethiopic punctuation and normalizes Qubee apostrophes', () => {
    expect(stripEthiopicPunctuation('ሀ፡ለ።')).toBe('ሀ ለ ');
    expect(normalizeQubeeApostrophes('hudhaa’aaʼ`')).toBe("hudhaa'aa'");
  });

  it('splits mixed-script tokens at Ethiopic/Latin boundaries', () => {
    expect(splitMixedScriptTokens(['helpአሁን'])).toEqual(['help', 'አሁን']);
  });

  it('fuzzy-matches Latin-letter variants', () => {
    expect(fuzzyMatchToken('halp', ['help'])).toBe('help');
    expect(fuzzyMatchToken('phoor', ['for'], 1)).toBe('for');
  });
});

describe('@safe-path/nlp dictionary', () => {
  it('filters out TODO_REVIEW placeholders', () => {
    expect(getActiveDangerEntries().every((e) => !e.phrase.startsWith('TODO_REVIEW'))).toBe(true);
    expect(getActiveSlangEntries().every((e) => !e.term.startsWith('TODO_REVIEW'))).toBe(true);
    expect(getActiveEuphemismEntries().every((e) => !e.phrase.startsWith('TODO_REVIEW'))).toBe(
      true,
    );
  });
});

describe('@safe-path/nlp danger & classify', () => {
  it('always routes danger signals to helplines FIRST regardless of other categories', () => {
    const result = analyzeMessage('He checks my phone and is hitting me right now');
    expect(result.danger).toBe(true);
    expect(result.danger_signals).toContain('danger-en-02');
    expect(result.content_ids[0]).toBe('helpline-placeholder-01');
    expect(result.content_ids[1]).toBe('helpline-placeholder-02');
    expect(result.routing_mode).toBe('proceed');
  });

  it('uses picture_cards when confidence is below 0.5', () => {
    const norm = normalizeText('hello there');
    const danger = checkDanger(norm);
    const classified = classifyMessage(norm, danger);
    expect(classified.category).toBe('unknown');
    expect(classified.confidence).toBeLessThan(0.5);
    expect(classified.routing_mode).toBe('picture_cards');
    expect(classified.needs_clarification).toBe(true);
  });

  it('uses confirm mode for mid-confidence matches (0.5..0.75)', () => {
    const result = analyzeMessage('he took my cash');
    expect(result.category).toBe('economic');
    expect(result.confidence).toBeGreaterThanOrEqual(0.5);
    expect(result.confidence).toBeLessThan(0.75);
    expect(result.routing_mode).toBe('confirm');
    expect(result.needs_clarification).toBe(true);
  });

  it('falls back safely to English when language is unknown', () => {
    const result = analyzeMessage('12345 ???');
    expect(result.language).toBe('en');
  });
});

describe('@safe-path/nlp redact', () => {
  it('scrubs phone numbers, names, locations, emails, and IDs', () => {
    const input =
      'My name is Test User 01, call 0900000000 or +251 91 000 0000, email test@example.com, ID AB-12345 in Sample Zone.';
    const { redactedText, redactedCount } = redactPII(input);
    expect(redactedText).not.toContain('Test User');
    expect(redactedText).not.toContain('0900000000');
    expect(redactedText).not.toContain('+251 91 000 0000');
    expect(redactedText).not.toContain('test@example.com');
    expect(redactedText).not.toContain('AB-12345');
    expect(redactedText).not.toContain('Sample Zone');
    expect(redactedText).toContain('[NAME]');
    expect(redactedText).toContain('[PHONE]');
    expect(redactedText).toContain('[EMAIL]');
    expect(redactedText).toContain('[ID]');
    expect(redactedText).toContain('[LOCATION]');
    expect(redactedCount).toBeGreaterThanOrEqual(5);
  });
});
