import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { filterChatLlmOutput } from '../../lib/llm/chatFilter.js';
import { selectRelevantCards } from '../../lib/llm/knowledgeBase.js';
import { LlmTimeoutError, type LlmProvider } from '../../lib/llm/provider.js';
import { createTestEnv } from '../../test/pgTestDb.js';

function makeEnv(aiEnabled: 'true' | 'false') {
  return createTestEnv({
    LOG_LEVEL: 'silent',
    AI_ENABLED: aiEnabled,
    AI_MODEL: 'mock-model',
    ANTHROPIC_API_KEY: '',
  });
}

describe('filterChatLlmOutput (safety & grounding filters)', () => {
  const allowedIds = new Set(['care-sv-window-01', 'glossary-pep-01', 'plan-step-safe-space-01']);

  it('accepts valid grounded JSON output', () => {
    const raw = JSON.stringify({
      reply:
        'I hear that this happened recently and you are worried about your health. Confidential medical care is available at a hospital One-Stop Center at your own pace.',
      language: 'en',
      content_ids: ['care-sv-window-01', 'glossary-pep-01'],
      follow_up_question: 'Are you in a safe place right now?',
      suggested_actions: ['care', 'support'],
      start_report: false,
      needs_human: true,
      risk_flag: true,
    });

    const res = filterChatLlmOutput(raw, allowedIds);
    expect(res.ok).toBe(true);
    expect(res.output?.content_ids).toEqual(['care-sv-window-01', 'glossary-pep-01']);
  });

  it('rejects invented phone numbers (including shortcodes like 7711 or 0911...)', () => {
    const raw = JSON.stringify({
      reply: 'Please call 0911223344 or 7711 right now for help.',
      language: 'en',
      content_ids: ['plan-step-safe-space-01'],
      follow_up_question: null,
      suggested_actions: ['support'],
      start_report: false,
      needs_human: false,
      risk_flag: false,
    });

    const res = filterChatLlmOutput(raw, allowedIds);
    expect(res.ok).toBe(false);
    expect(res.rejectionReason).toBe('invented_phone_number');
  });

  it('rejects invented street/kebele addresses', () => {
    const raw = JSON.stringify({
      reply: 'Go to Bole Road Kebele 04 House No. 12 to get help.',
      language: 'en',
      content_ids: ['plan-step-safe-space-01'],
      follow_up_question: null,
      suggested_actions: ['support'],
      start_report: false,
      needs_human: false,
      risk_flag: false,
    });

    const res = filterChatLlmOutput(raw, allowedIds);
    expect(res.ok).toBe(false);
    expect(res.rejectionReason).toBe('invented_address');
  });

  it('rejects unknown content_ids not in REVIEWED_CONTENT', () => {
    const raw = JSON.stringify({
      reply: 'You can explore confidential support options below.',
      language: 'en',
      content_ids: ['invented-card-999'],
      follow_up_question: null,
      suggested_actions: ['support'],
      start_report: false,
      needs_human: false,
      risk_flag: false,
    });

    const res = filterChatLlmOutput(raw, allowedIds);
    expect(res.ok).toBe(false);
    expect(res.rejectionReason).toBe('unknown_content_id');
  });

  it('rejects unsafe advice (e.g. confronting abuser or medication doses)', () => {
    const unsafe = JSON.stringify({
      reply: 'You should confront your husband tonight about this.',
      language: 'en',
      content_ids: ['plan-step-safe-space-01'],
      follow_up_question: null,
      suggested_actions: ['support'],
      start_report: false,
      needs_human: false,
      risk_flag: false,
    });
    expect(filterChatLlmOutput(unsafe, allowedIds).ok).toBe(false);

    const unreviewedDose = JSON.stringify({
      reply: 'Take 200 mg tablets as soon as possible.',
      language: 'en',
      content_ids: ['care-sv-window-01'],
      follow_up_question: null,
      suggested_actions: ['care'],
      start_report: false,
      needs_human: false,
      risk_flag: false,
    });
    expect(filterChatLlmOutput(unreviewedDose, allowedIds).ok).toBe(false);
  });
});

describe('selectRelevantCards (Phase b knowledge retrieval)', () => {
  it('picks 72-hour PEP & sexual assault cards for assault/PEP queries', () => {
    const cards = selectRelevantCards('I was sexually assaulted yesterday, what is PEP?', {
      timeSinceIncident: 'within_72h',
    });
    const ids = cards.map((c) => c.id);
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(cards.length).toBeLessThanOrEqual(5);
    expect(ids).toContain('glossary-pep-01');
    expect(ids).toContain('care-sv-window-01');
  });

  it('picks phone safety card for phone monitoring queries', () => {
    const cards = selectRelevantCards('My partner checks my phone and tracks my messages');
    const ids = cards.map((c) => c.id);
    expect(ids).toContain('tech-abuse-monitoring-01');
  });

  it('picks legal aid & financial barrier cards for money/divorce queries', () => {
    const cards = selectRelevantCards(
      'I have no money for transport and want legal advice on divorce',
    );
    const ids = cards.map((c) => c.id);
    expect(ids).toContain('friction-cost-transport-01');
    expect(ids).toContain('path-legal-aid-01');
  });
});

describe('POST /api/v1/ai/chat', () => {
  const apps: Array<Awaited<ReturnType<typeof buildApp>>> = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) await app.close();
    }
  });

  it('never calls the LLM when danger is detected on-device', async () => {
    let llmCalled = false;
    const mockProvider: LlmProvider = {
      name: 'mock',
      async classify() {
        llmCalled = true;
        return { rawText: '{}' };
      },
      async chat() {
        llmCalled = true;
        return { rawText: '{}' };
      },
    };

    const app = await buildApp(makeEnv('true'), { llmProvider: mockProvider });
    apps.push(app);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      payload: {
        scrubbed_text: 'He has a knife and is threatening to kill me right now',
        history: [],
        session_id: 'chat-danger-01',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(llmCalled).toBe(false);
    const body = res.json();
    expect(body.danger).toBe(true);
    expect(body.risk_flag).toBe(true);
    expect(body.needs_human).toBe(true);
    expect(body.content_ids).toContain('emergency-helpline-card');
  });

  it('retries once with stricter instructions if first LLM output is rejected, then succeeds', async () => {
    let calls = 0;
    const mockProvider: LlmProvider = {
      name: 'mock',
      async classify() {
        return { rawText: '{}' };
      },
      async chat() {
        calls += 1;
        if (calls === 1) {
          // First response invents a phone number -> should be rejected
          return {
            rawText: JSON.stringify({
              reply: 'Call 7711 immediately.',
              language: 'en',
              content_ids: ['plan-step-safe-space-01'],
              follow_up_question: null,
              suggested_actions: ['support'],
              start_report: false,
              needs_human: false,
              risk_flag: false,
            }),
          };
        }
        // Second response obeys rules
        return {
          rawText: JSON.stringify({
            reply:
              'It sounds like you are worried about your safety at home. You do not have to decide anything alone, and confidential support options are available below.',
            language: 'en',
            content_ids: ['plan-step-safe-space-01'],
            follow_up_question: 'Are you in a safe place right now?',
            suggested_actions: ['support', 'safety_plan'],
            start_report: false,
            needs_human: false,
            risk_flag: false,
          }),
        };
      },
    };

    const app = await buildApp(makeEnv('true'), { llmProvider: mockProvider });
    apps.push(app);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      payload: {
        scrubbed_text: 'I am scared at home and need a safe space',
        history: [{ role: 'user', text: 'Hello' }],
        session_id: 'chat-retry-01',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(calls).toBe(2);
    const body = res.json();
    expect(body.source).toBe('llm');
    expect(body.mode).toBe('llm');
    expect(body.follow_up_question).toBe('Are you in a safe place right now?');
  });

  it('falls back gracefully to rules on LLM timeout without exposing errors', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      async classify() {
        throw new LlmTimeoutError();
      },
      async chat() {
        throw new LlmTimeoutError();
      },
    };

    const app = await buildApp(makeEnv('true'), { llmProvider: mockProvider });
    apps.push(app);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      payload: {
        scrubbed_text: 'My partner checks my phone every night',
        history: [],
        session_id: 'chat-timeout-01',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('unavailable');
    expect(body.source).toBe('fallback');
    expect(body.reply.length).toBeGreaterThan(10);
  });
});
