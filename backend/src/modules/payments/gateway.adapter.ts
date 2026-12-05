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
 * Multi-method Ethiopian Gateway Adapter (e.g. Chapa / ArifPay).
 * Covers CBE Birr, Telebirr, Awash, and card rails behind one interface.
 * Live integration requires: CHAPA_SECRET_KEY, CHAPA_WEBHOOK_SECRET.
 */
export class GatewayAdapter implements PaymentProvider {
  readonly method = 'gateway' as const;

  constructor(private readonly env: AppEnv) {}

  async initiatePayment(
    _org: PaymentOrgContext,
    plan: PaymentPlanContext,
    amountEtb: number,
    reference: string,
  ): Promise<InitiatePaymentResult> {
    if (this.env.PAYMENT_MODE === 'live') {
      // TODO(live-gateway): POST https://api.chapa.co/v1/transaction/initialize with Bearer CHAPA_SECRET_KEY
      // and return data.checkout_url as redirectUrl.
      throw new Error('Live Gateway (Chapa) credentials are not configured yet.');
    }

    return {
      providerReference: reference,
      mode: 'mock',
      nextAction: 'mock_checkout',
      instructions: `Mock Ethiopian Gateway (Chapa-compatible) checkout for ${plan.name}: ${amountEtb.toLocaleString()} ETB (Ref: ${reference})`,
    };
  }

  async verifyPayment(
    reference: string,
    mockOutcome: 'paid' | 'failed' = 'paid',
  ): Promise<VerifyPaymentResult> {
    if (this.env.PAYMENT_MODE === 'live') {
      // TODO(live-gateway): GET https://api.chapa.co/v1/transaction/verify/{reference} with CHAPA_SECRET_KEY.
      throw new Error('Live Gateway verification is not configured yet.');
    }

    return {
      providerReference: reference,
      status: mockOutcome,
      message:
        mockOutcome === 'paid' ? 'Mock Gateway payment confirmed.' : 'Mock Gateway payment failed.',
    };
  }

  async handleWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookParseResult> {
    const secret = this.env.CHAPA_WEBHOOK_SECRET || 'mock-gateway-webhook-secret';
    const sigHeader = headers['x-chapa-signature'] ?? headers['chapa-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const verified =
      typeof signature === 'string' &&
      signature.length === expected.length &&
      timingSafeEqual(Buffer.from(signature), Buffer.from(expected));

    const parsed = JSON.parse(rawBody) as { tx_ref?: string; reference?: string; status?: string };
    return {
      verified,
      providerReference: parsed.tx_ref ?? parsed.reference ?? '',
      status: parsed.status === 'success' || parsed.status === 'paid' ? 'paid' : 'failed',
    };
  }
}
