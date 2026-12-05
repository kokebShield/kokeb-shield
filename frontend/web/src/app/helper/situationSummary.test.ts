import { analyzeMessage } from '@safe-path/nlp';
import { describe, expect, it } from 'vitest';
import {
  buildRedactedHistoryTurns,
  createEmptySituationSummary,
  toBackendSituationSummary,
  updateSituationSummary,
} from './situationSummary.js';

describe('situationSummary (Phase c)', () => {
  it('updates topic, safety, children, injury, and timing from redacted text', () => {
    const initial = createEmptySituationSummary(null);
    const text = 'He hit me yesterday and I have a bruise. I am scared for my children.';
    const analysis = analyzeMessage(text);

    const updated = updateSituationSummary(initial, analysis.redactedText, analysis, null);
    expect(updated.topic).toBe('physical');
    expect(updated.childrenInvolved).toBe(true);
    expect(updated.injury).toBe(true);
    expect(updated.timeSinceIncident).toBe('within_72h');

    const backendPayload = toBackendSituationSummary(updated);
    expect(backendPayload.topic).toBe('physical');
    expect(backendPayload.childrenInvolved).toBe(true);
    expect('askedQuestions' in backendPayload).toBe(false);
    expect('usedVariantIds' in backendPayload).toBe(false);
  });

  it('redacts phone numbers and emails from history turns and caps to last 8 turns', () => {
    const messages = [
      { id: 'welcome', role: 'assistant' as const, text: 'Welcome' },
      ...Array.from({ length: 10 }, (_, idx) => ({
        id: `m-${idx}`,
        role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
        text: `Turn ${idx}: call me at 0911223344 or email test@example.com`,
      })),
    ];

    const turns = buildRedactedHistoryTurns(messages, 8);
    expect(turns.length).toBe(8);
    expect(turns[0]?.text).toContain('Turn 2');
    for (const turn of turns) {
      expect(turn.text).not.toContain('0911223344');
      expect(turn.text).not.toContain('test@example.com');
    }
  });
});
