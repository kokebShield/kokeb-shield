import type {
  InitiatePaymentResult,
  PaymentOrgContext,
  PaymentPlanContext,
  PaymentProvider,
  VerifyPaymentResult,
  WebhookParseResult,
} from './provider.js';

/**
 * Manual Ethiopian Bank Transfer Adapter (CBE, Awash, Dashen, Abyssinia, etc.).
 * Remains pending_verification until an admin reviews the uploaded receipt and approves.
 */
export class BankTransferAdapter implements PaymentProvider {
  readonly method = 'bank_transfer' as const;

  async initiatePayment(
    _org: PaymentOrgContext,
    plan: PaymentPlanContext,
    amountEtb: number,
    reference: string,
  ): Promise<InitiatePaymentResult> {
    return {
      providerReference: reference,
      mode: 'live',
      nextAction: 'bank_instructions',
      instructions: `Transfer ${amountEtb.toLocaleString()} ETB for ${plan.name} to one of the configured Safe Path bank accounts and include reference "${reference}" in the transfer note.`,
    };
  }

  async verifyPayment(reference: string): Promise<VerifyPaymentResult> {
    return {
      providerReference: reference,
      status: 'pending_verification',
      message: 'Bank transfer requires admin receipt verification.',
    };
  }

  async handleWebhook(): Promise<WebhookParseResult> {
    return { verified: false, providerReference: '', status: 'failed' };
  }
}
