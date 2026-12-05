import type { Language, SmsInboundResponse } from '@safe-path/shared';

/**
 * SIMULATED SMS gateway interface — no real telecom or SMS provider integration.
 * Phone numbers are never requested, stored, or logged.
 */
export interface SmsGateway {
  handleInboundKeyword(keyword: string, locale?: Language): Promise<SmsInboundResponse>;
}

const KEYWORD_MAP = new Map<string, { reply: string; contentIds: string[] }>([
  [
    'HELP',
    {
      reply:
        'SIMULATED SMS REPLY (SYNTHETIC): Placeholder options — reply CARE, SHELTER, or LEGAL. Not monitored.',
      contentIds: ['rightnow-placeholder-01'],
    },
  ],
  [
    'CARE',
    {
      reply:
        'SIMULATED SMS REPLY (SYNTHETIC): Synthetic health care info placeholder. Not clinical advice.',
      contentIds: ['care-placeholder-01'],
    },
  ],
  [
    'SHELTER',
    {
      reply: 'SIMULATED SMS REPLY (SYNTHETIC): Synthetic shelter directory placeholder.',
      contentIds: ['rightnow-placeholder-02'],
    },
  ],
  [
    'LEGAL',
    {
      reply:
        'SIMULATED SMS REPLY (SYNTHETIC): Synthetic legal rights placeholder. Not legal advice.',
      contentIds: ['rights-placeholder-01'],
    },
  ],
]);

export class MockSmsGateway implements SmsGateway {
  async handleInboundKeyword(keyword: string, _locale?: Language): Promise<SmsInboundResponse> {
    const normalized = keyword.trim().toUpperCase();
    const match = KEYWORD_MAP.get(normalized);

    if (match) {
      return {
        simulated: true,
        reply: match.reply,
        contentIds: match.contentIds,
      };
    }

    return {
      simulated: true,
      reply:
        'SIMULATED SMS REPLY (SYNTHETIC): Unrecognized keyword. Send HELP for synthetic options.',
      contentIds: ['rightnow-placeholder-01'],
    };
  }
}
