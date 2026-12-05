import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../env.js';
import { createFeatureGuard } from '../../plugins/featureGuard.js';
import { BankTransferAdapter } from './bankTransfer.adapter.js';
import { GatewayAdapter } from './gateway.adapter.js';
import { generatePaymentReceiptPdf } from './receiptPdf.js';
import {
  PaymentForbiddenError,
  confirmPaymentIdempotent,
  getAuthorizedReceiptPdf,
  handlePaymentWebhook,
  verifyBankPaymentAdmin,
  verifyOrgPayment,
} from './service.js';
import { TelebirrAdapter } from './telebirr.adapter.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/test',
  CORS_ORIGINS: 'http://localhost:3000',
  APP_ENCRYPTION_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  PAYMENT_MODE: 'mock',
  TELEBIRR_WEBHOOK_SECRET: 'telebirr-test-secret',
  CHAPA_WEBHOOK_SECRET: 'chapa-test-secret',
});

const mocks = vi.hoisted(() => ({
  activateLicenceForPlan: vi.fn().mockResolvedValue('lic-001'),
  hasFeature: vi.fn(),
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../licensing/service.js', () => ({
  activateLicenceForPlan: mocks.activateLicenceForPlan,
  hasFeature: mocks.hasFeature,
}));

vi.mock('../audit/service.js', () => ({
  writeAuditLog: mocks.writeAuditLog,
}));

function makeMockDb(paymentRow: Record<string, unknown> | null) {
  const updatedPayloads: Record<string, unknown>[] = [];
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (paymentRow ? [paymentRow] : []),
        }),
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updatedPayloads.push(values);
        return {
          where: async () => [],
        };
      },
    }),
  };
  return { db: db as unknown as Parameters<typeof confirmPaymentIdempotent>[0], updatedPayloads };
}

describe('payments, webhooks, feature gating, and org isolation', () => {
  it('activates licence and features on payment confirmation (mock Telebirr)', async () => {
    mocks.activateLicenceForPlan.mockClear();
    mocks.writeAuditLog.mockClear();

    const adapter = new TelebirrAdapter(testEnv);
    const init = await adapter.initiatePayment(
      { id: 'org-1', name: 'Org 1', email: 'org1@example.org', phone: '+251900000001' },
      { id: 'plan-1', key: 'standard', name: 'Standard NGO Plan', yearlyPriceEtb: 131200 },
      131200,
      'SP-TEST-001',
    );
    expect(init.mode).toBe('mock');
    expect(init.nextAction).toBe('mock_checkout');

    const { db, updatedPayloads } = makeMockDb({
      id: 'pay-1',
      organization_id: 'org-1',
      plan_id: 'plan-1',
      amount_etb: 131200,
      method: 'telebirr',
      provider_reference: 'SP-TEST-001',
      status: 'pending',
    });

    const res = await confirmPaymentIdempotent(db, 'SP-TEST-001', 'paid', 'staff-1', 'Mock paid');
    expect(res).toEqual({ status: 'paid', alreadyProcessed: false });
    expect(updatedPayloads[0]?.['status']).toBe('paid');
    expect(mocks.activateLicenceForPlan).toHaveBeenCalledTimes(1);
    expect(mocks.writeAuditLog).toHaveBeenCalledTimes(1);
  });

  it('ignores duplicate webhook callbacks idempotently without activating twice', async () => {
    mocks.activateLicenceForPlan.mockClear();

    const payload = JSON.stringify({ tx_ref: 'SP-DUP-001', status: 'success' });
    const sig = createHmac('sha256', testEnv.CHAPA_WEBHOOK_SECRET).update(payload).digest('hex');

    const { db } = makeMockDb({
      id: 'pay-dup',
      organization_id: 'org-1',
      plan_id: 'plan-1',
      amount_etb: 131200,
      method: 'gateway',
      provider_reference: 'SP-DUP-001',
      status: 'paid',
    });

    const result = await handlePaymentWebhook(db, testEnv, 'gateway', payload, {
      'x-chapa-signature': sig,
    });
    expect(result).toEqual({ status: 'paid', alreadyProcessed: true });
    expect(mocks.activateLicenceForPlan).not.toHaveBeenCalled();

    // Also verifies invalid signature is rejected
    await expect(
      handlePaymentWebhook(db, testEnv, 'gateway', payload, { 'x-chapa-signature': 'bad-sig' }),
    ).rejects.toBeInstanceOf(PaymentForbiddenError);
  });

  it('does not activate licence or features when bank transfer is rejected by admin', async () => {
    mocks.activateLicenceForPlan.mockClear();
    mocks.writeAuditLog.mockClear();

    const bank = new BankTransferAdapter();
    const init = await bank.initiatePayment(
      { id: 'org-2', name: 'Org 2', email: 'org2@example.org', phone: '+251900000002' },
      { id: 'plan-1', key: 'standard', name: 'Standard NGO Plan', yearlyPriceEtb: 131200 },
      131200,
      'SP-BANK-001',
    );
    expect(init.nextAction).toBe('bank_instructions');

    const { db, updatedPayloads } = makeMockDb({
      id: 'pay-bank-1',
      organization_id: 'org-2',
      plan_id: 'plan-1',
      amount_etb: 131200,
      method: 'bank_transfer',
      provider_reference: 'SP-BANK-001',
      status: 'pending_verification',
    });

    await verifyBankPaymentAdmin(db, 'admin-1', 'pay-bank-1', 'reject', 'Receipt illegible');
    expect(updatedPayloads[0]?.['status']).toBe('rejected');
    expect(updatedPayloads[0]?.['rejection_reason']).toBe('Receipt illegible');
    expect(mocks.activateLicenceForPlan).not.toHaveBeenCalled();
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ action: 'admin.payment.rejected', reason: 'Receipt illegible' }),
    );
  });

  it('blocks paid features via backend featureGuard when licence is expired or feature locked', async () => {
    mocks.hasFeature.mockResolvedValueOnce(false);
    const { db } = makeMockDb(null);
    const guard = createFeatureGuard(db, 'consultant_desk');

    const sendMock = vi.fn();
    const statusMock = vi.fn().mockReturnValue({ send: sendMock });
    const fakeReply = { status: statusMock } as unknown as Parameters<typeof guard>[1];
    const fakeReq = {
      staff: {
        id: 'u-1',
        serviceId: 'svc-1',
        organizationId: 'org-expired',
        role: 'org_user',
        email: 'org@example.org',
        mfaVerified: true,
      },
    } as unknown as Parameters<typeof guard>[0];

    await guard(fakeReq, fakeReply);
    expect(statusMock).toHaveBeenCalledWith(403);
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: 'FORBIDDEN' }),
      }),
    );
  });

  it('prevents an organization from verifying or downloading another organization data', async () => {
    const { db } = makeMockDb({
      id: 'pay-other',
      organization_id: 'org-A',
      plan_id: 'plan-1',
      amount_etb: 131200,
      method: 'telebirr',
      provider_reference: 'SP-ORG-A',
      status: 'paid',
      created_at: new Date(),
    });

    await expect(
      verifyOrgPayment(db, testEnv, 'org-B', 'SP-ORG-A', 'paid', 'staff-b'),
    ).rejects.toBeInstanceOf(PaymentForbiddenError);

    await expect(
      getAuthorizedReceiptPdf(
        db,
        {
          id: 'staff-b',
          serviceId: 'svc-1',
          organizationId: 'org-B',
          role: 'org_user',
          email: 'b@example.org',
          mfaVerified: true,
        },
        'SP-ORG-A',
      ),
    ).rejects.toBeInstanceOf(PaymentForbiddenError);

    // Confirm gateway adapter & PDF generator produce valid outputs
    const gw = new GatewayAdapter(testEnv);
    const gwInit = await gw.initiatePayment(
      { id: 'org-A', name: 'Org A', email: 'a@example.org', phone: '+251900000001' },
      { id: 'plan-1', key: 'standard', name: 'Standard NGO Plan', yearlyPriceEtb: 131200 },
      131200,
      'SP-GW-1',
    );
    expect(gwInit.mode).toBe('mock');

    const pdf = generatePaymentReceiptPdf({
      organizationName: 'Synthetic NGO',
      planName: 'Standard NGO Plan',
      amountEtb: 131200,
      method: 'telebirr',
      reference: 'SP-ORG-A',
      paidAtIso: '2026-12-05T08:00:00.000Z',
    });
    expect(pdf.toString('utf8')).toContain('%PDF-1.4');
    expect(pdf.toString('utf8')).toContain('131,200 ETB');
  });
});
