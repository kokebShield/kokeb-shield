import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AppEnv } from '../../env.js';
import type {
  InitiatePaymentResult,
  PaymentOrgContext,
  PaymentPlanContext,
  PaymentProvider,
  VerifyPaymentResult,
  WebhookParseResult,
} from './provider.js';

/**
 * Telebirr Mobile Money Adapter.
 * Uses mock checkout flow when PAYMENT_MODE=mock.
 * Live integration requires: TELEBIRR_MERCHANT_ID, TELEBIRR_APP_ID, TELEBIRR_APP_KEY, TELEBIRR_WEBHOOK_SECRET.
 */
export class TelebirrAdapter implements PaymentProvider {
  readonly method = 'telebirr' as const;

  constructor(private readonly env: AppEnv) {}

  async initiatePayment(
    _org: PaymentOrgContext,
    plan: PaymentPlanContext,
    amountEtb: number,
    reference: string,
  ): Promise<InitiatePaymentResult> {
    if (this.env.PAYMENT_MODE === 'live') {
      // TODO(live-telebirr): Sign request with TELEBIRR_APP_ID, TELEBIRR_MERCHANT_ID, TELEBIRR_APP_KEY
      // and call Ethio Telecom Telebirr H5/WebPay pre-order endpoint to obtain a live checkout URL.
      throw new Error('Live Telebirr credentials are not configured yet.');
    }

    return {
      providerReference: reference,
      mode: 'mock',
      nextAction: 'mock_checkout',
      pushPrompt: `Mock Telebirr push for ${plan.name}: ${amountEtb.toLocaleString()} ETB (Ref: ${reference})`,
    };
  }

  async verifyPayment(
    reference: string,
    mockOutcome: 'paid' | 'failed' = 'paid',
  ): Promise<VerifyPaymentResult> {
    if (this.env.PAYMENT_MODE === 'live') {
      // TODO(live-telebirr): Query Telebirr order-status endpoint with TELEBIRR_MERCHANT_ID & reference.
      throw new Error('Live Telebirr verification is not configured yet.');
    }
    return {
      providerReference: reference,
      status: mockOutcome,
      message:
        mockOutcome === 'paid'
          ? 'Mock Telebirr payment confirmed.'
          : 'Mock Telebirr payment failed.',
    };
  }

  async handleWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookParseResult> {
    const secret = this.env.TELEBIRR_WEBHOOK_SECRET || 'mock-telebirr-webhook-secret';
    const sigHeader = headers['x-telebirr-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const verified =
      typeof signature === 'string' &&
      signature.length === expected.length &&
      timingSafeEqual(Buffer.from(signature), Buffer.from(expected));

    const parsed = JSON.parse(rawBody) as { reference?: string; status?: string };
    return {
      verified,
      providerReference: parsed.reference ?? '',
      status: parsed.status === 'paid' ? 'paid' : 'failed',
    };
  }
}
