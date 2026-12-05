import type { SmsInboundRequest, SmsInboundResponse } from '@safe-path/shared';
import { MockSmsGateway, type SmsGateway } from '../../lib/gateways/sms.js';

const defaultGateway = new MockSmsGateway();

export async function handleSimulatedSmsInbound(
  input: SmsInboundRequest,
  gateway: SmsGateway = defaultGateway,
): Promise<SmsInboundResponse> {
  return gateway.handleInboundKeyword(input.keyword, input.locale);
}
