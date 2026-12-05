import type { PaymentMethod } from '@safe-path/shared';

export interface PaymentOrgContext {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface PaymentPlanContext {
  id: string;
  key: string;
  name: string;
  yearlyPriceEtb: number;
}

export interface InitiatePaymentResult {
  providerReference: string;
  mode: 'mock' | 'live';
  nextAction: 'mock_checkout' | 'redirect' | 'push_prompt' | 'bank_instructions';
  redirectUrl?: string;
  pushPrompt?: string;
  instructions?: string;
}

export interface VerifyPaymentResult {
  providerReference: string;
  status: 'paid' | 'failed' | 'pending' | 'pending_verification';
  message: string;
}

export interface WebhookParseResult {
  verified: boolean;
  providerReference: string;
  status: 'paid' | 'failed';
}

export interface PaymentProvider {
  readonly method: PaymentMethod;
  initiatePayment(
    org: PaymentOrgContext,
    plan: PaymentPlanContext,
    amountEtb: number,
    reference: string,
  ): Promise<InitiatePaymentResult>;
  verifyPayment(reference: string, mockOutcome?: 'paid' | 'failed'): Promise<VerifyPaymentResult>;
  handleWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<WebhookParseResult>;
}
