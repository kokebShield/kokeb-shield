import type {
  OrganizationDetail,
  PaymentMethod,
  PaymentSummary,
  PlanItem,
  StaffProfile,
} from '@safe-path/shared';
import { Button, Card } from '@safe-path/ui';
import { useCallback, useEffect, useState } from 'react';
import {
  licensingApi,
  type BankAccountItem,
  type PaymentInitiationResponse,
} from '../lib/licensingApi.js';

function statusBadgeClass(status: string): string {
  if (status === 'active' || status === 'paid') return 'bg-[#1b4332] text-white';
  if (status === 'pending' || status === 'pending_payment' || status === 'pending_verification') {
    return 'bg-[#9a6b12] text-white';
  }
  return 'bg-[#6b2d26] text-white';
}

const DEMO_PLANS: PlanItem[] = [
  {
    id: 'demo-plan-starter',
    key: 'starter',
    name: 'Starter Partner Plan',
    yearlyPriceEtb: 45000,
    active: true,
    featureKeys: ['partner_portal', 'referral_passport', 'live_capacity'],
  },
  {
    id: 'demo-plan-standard',
    key: 'standard',
    name: 'Standard NGO Plan',
    yearlyPriceEtb: 131200,
    active: true,
    featureKeys: [
      'partner_portal',
      'referral_passport',
      'live_capacity',
      'consultant_desk',
      'evidence_vault',
      'trend_export',
    ],
  },
];

const DEMO_BANKS: BankAccountItem[] = [
  {
    id: 'demo-bank-cbe',
    bankName: 'Commercial Bank of Ethiopia (CBE)',
    accountName: 'Safe Path Platform (Synthetic Demo)',
    accountNumber: '1000-0000-0001-SYNTH',
    branch: 'Addis Ababa Main (Synthetic)',
  },
  {
    id: 'demo-bank-awash',
    bankName: 'Awash Bank',
    accountName: 'Safe Path Platform (Synthetic Demo)',
    accountNumber: '0132-0000-0002-SYNTH',
    branch: 'Bole Branch (Synthetic)',
  },
  {
    id: 'demo-bank-dashen',
    bankName: 'Dashen Bank',
    accountName: 'Safe Path Platform (Synthetic Demo)',
    accountNumber: '5001-0000-0003-SYNTH',
    branch: 'Piassa Branch (Synthetic)',
  },
];

function buildInitialDemoDetail(staff: StaffProfile): OrganizationDetail {
  return {
    organization: {
      id: 'demo-org-001',
      name: 'Demo Partner Organization',
      type: 'shelter_ngo',
      region: 'Addis Ababa',
      contactName: 'Partner Coordinator',
      email: staff.email,
      phone: '+251-11-000-0101',
      status: 'active',
      licenceStatus: 'none',
      planName: 'Standard NGO Plan',
      endsAt: null,
      createdAt: new Date().toISOString(),
    },
    licence: {
      id: 'demo-lic-001',
      planId: 'demo-plan-standard',
      planKey: 'standard',
      planName: 'Standard NGO Plan',
      yearlyPriceEtb: 131200,
      status: 'none',
      startsAt: null,
      endsAt: null,
      daysRemaining: null,
      renewalReminder: 'none',
    },
    features: [
      {
        key: 'partner_portal',
        name: 'Partner Portal Access',
        description: 'Core Partner Portal workspace and MFA-protected organization dashboard.',
        enabled: false,
        source: 'plan',
        reason: null,
      },
      {
        key: 'referral_passport',
        name: 'Referral Passport Intake',
        description: 'Redeem consented 6-character Tell-once Passports and manage referrals.',
        enabled: false,
        source: 'plan',
        reason: null,
      },
      {
        key: 'live_capacity',
        name: 'Live Capacity Updates',
        description: 'Publish real-time shelter bed and clinical availability to the directory.',
        enabled: false,
        source: 'plan',
        reason: null,
      },
      {
        key: 'consultant_desk',
        name: 'Consultant Desk',
        description: 'Dedicated psychosocial and volunteer consultant coordination workspace.',
        enabled: false,
        source: 'plan',
        reason: null,
      },
      {
        key: 'evidence_vault',
        name: 'Evidence Vault Hash Verification',
        description:
          'Verify local SHA-256 evidence integrity receipts without storing survivor files.',
        enabled: false,
        source: 'plan',
        reason: null,
      },
      {
        key: 'trend_export',
        name: 'Anonymized Trend Export',
        description: 'Export aggregated, zero-PII regional demand and service-gap reports.',
        enabled: false,
        source: 'plan',
        reason: null,
      },
    ],
    payments: [],
  };
}

export function PartnerLicense({ staff }: { staff: StaffProfile }) {
  const isLiveOrg = Boolean(staff.organizationId) && !staff.id.startsWith('demo-');
  const [detail, setDetail] = useState<OrganizationDetail>(() => buildInitialDemoDetail(staff));
  const [plans, setPlans] = useState<PlanItem[]>(DEMO_PLANS);
  const [selectedPlanId, setSelectedPlanId] = useState('demo-plan-standard');
  const [method, setMethod] = useState<PaymentMethod>('telebirr');
  const [checkout, setCheckout] = useState<PaymentInitiationResponse | null>(null);
  const [txNumber, setTxNumber] = useState('');
  const [transferDate, setTransferDate] = useState('2026-12-05');
  const [receiptFile, setReceiptFile] = useState<{ mimeType: string; fileBase64: string } | null>(
    null,
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLive = useCallback(async () => {
    if (!isLiveOrg) return;
    try {
      setError(null);
      const [d, p] = await Promise.all([licensingApi.getOrgLicence(), licensingApi.listOrgPlans()]);
      setDetail(d);
      setPlans(p.plans);
      if (p.plans[0]) {
        setSelectedPlanId((prev) => prev || d.licence?.planId || p.plans[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Partner Licence');
    }
  }, [isLiveOrg]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  const handleStartCheckout = async () => {
    const plan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
    if (!plan) return;
    setError(null);
    setStatusMsg(null);

    if (!isLiveOrg) {
      const ref = `SP-DEMO-${Date.now().toString(36).toUpperCase()}`;
      setCheckout({
        paymentId: `pay-${Date.now()}`,
        amountEtb: plan.yearlyPriceEtb,
        initiation: {
          providerReference: ref,
          mode: 'mock',
          nextAction: method === 'bank_transfer' ? 'bank_instructions' : 'mock_checkout',
          ...(method === 'telebirr'
            ? {
                pushPrompt: `Mock Telebirr push for ${plan.name}: ${plan.yearlyPriceEtb.toLocaleString()} ETB (Ref: ${ref})`,
              }
            : method === 'gateway'
              ? {
                  instructions: `Mock Ethiopian Gateway (Chapa-compatible) checkout for ${plan.name}: ${plan.yearlyPriceEtb.toLocaleString()} ETB (Ref: ${ref})`,
                }
              : {
                  instructions: `Transfer ${plan.yearlyPriceEtb.toLocaleString()} ETB for ${plan.name} to one of the configured Safe Path bank accounts and include reference "${ref}" in the transfer note.`,
                }),
        },
        ...(method === 'bank_transfer' ? { bankAccounts: DEMO_BANKS } : {}),
      });
      return;
    }

    try {
      const res = await licensingApi.initiateOrgPayment(plan.id, method);
      setCheckout(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initiate payment');
    }
  };

  const handleMockOutcome = async (outcome: 'paid' | 'failed') => {
    if (!checkout) return;
    setError(null);

    if (!isLiveOrg) {
      const plan = plans.find((p) => p.id === selectedPlanId) ?? plans[0]!;
      const now = new Date();
      const endsAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      const newPayment: PaymentSummary = {
        id: checkout.paymentId,
        organizationId: detail.organization.id,
        planId: plan.id,
        planName: plan.name,
        amountEtb: checkout.amountEtb,
        method,
        providerReference: checkout.initiation.providerReference,
        status: outcome,
        hasReceipt: false,
        transactionNumber: null,
        transferDate: null,
        verifiedByEmail: outcome === 'paid' ? 'mock-gateway' : null,
        verifiedAt: outcome === 'paid' ? now.toISOString() : null,
        rejectionReason: outcome === 'failed' ? 'Simulated payment failure' : null,
        createdAt: now.toISOString(),
      };
      setDetail((prev) => ({
        ...prev,
        organization: {
          ...prev.organization,
          licenceStatus: outcome === 'paid' ? 'active' : prev.organization.licenceStatus,
        },
        licence:
          outcome === 'paid'
            ? {
                id: prev.licence?.id ?? 'demo-lic-001',
                planId: plan.id,
                planKey: plan.key,
                planName: plan.name,
                yearlyPriceEtb: plan.yearlyPriceEtb,
                status: 'active',
                startsAt: now.toISOString(),
                endsAt: endsAt.toISOString(),
                daysRemaining: 365,
                renewalReminder: 'none',
              }
            : prev.licence,
        features:
          outcome === 'paid'
            ? prev.features.map((f) => ({
                ...f,
                enabled: plan.featureKeys.includes(f.key),
              }))
            : prev.features,
        payments: [newPayment, ...prev.payments],
      }));
      setStatusMsg(
        outcome === 'paid'
          ? 'Payment confirmed! Your Partner Licence and plan features are now active.'
          : 'Simulated payment failed. You can retry anytime.',
      );
      setCheckout(null);
      return;
    }

    try {
      const res = await licensingApi.verifyOrgPayment(
        checkout.initiation.providerReference,
        outcome,
      );
      setStatusMsg(
        res.status === 'paid'
          ? 'Payment confirmed! Your Partner Licence and plan features are now active.'
          : 'Simulated payment failed. You can retry anytime.',
      );
      setCheckout(null);
      await loadLive();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleFileChange = (file: File | null) => {
    if (!file) {
      setReceiptFile(null);
      return;
    }
    if (!['image/png', 'image/jpeg', 'application/pdf'].includes(file.type)) {
      setError('Receipt must be a PNG, JPEG, or PDF file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Receipt file must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1]! : result;
      setReceiptFile({ mimeType: file.type, fileBase64: base64 });
    };
    reader.readAsDataURL(file);
  };

  const handleBankUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout || !receiptFile) {
      setError('Please select a receipt image or PDF before submitting.');
      return;
    }
    if (!isLiveOrg) {
      const plan = plans.find((p) => p.id === selectedPlanId) ?? plans[0]!;
      const newPayment: PaymentSummary = {
        id: checkout.paymentId,
        organizationId: detail.organization.id,
        planId: plan.id,
        planName: plan.name,
        amountEtb: checkout.amountEtb,
        method: 'bank_transfer',
        providerReference: checkout.initiation.providerReference,
        status: 'pending_verification',
        hasReceipt: true,
        transactionNumber: txNumber,
        transferDate,
        verifiedByEmail: null,
        verifiedAt: null,
        rejectionReason: null,
        createdAt: new Date().toISOString(),
      };
      setDetail((prev) => ({
        ...prev,
        licence: prev.licence ? { ...prev.licence, status: 'pending_payment' } : prev.licence,
        payments: [newPayment, ...prev.payments],
      }));
      setStatusMsg('Bank transfer receipt uploaded. Status is pending admin verification.');
      setCheckout(null);
      setTxNumber('');
      setReceiptFile(null);
      return;
    }

    try {
      setError(null);
      await licensingApi.uploadBankProof(checkout.initiation.providerReference, {
        transactionNumber: txNumber,
        transferDate,
        mimeType: receiptFile.mimeType,
        fileBase64: receiptFile.fileBase64,
      });
      setStatusMsg('Bank transfer receipt uploaded. Status is pending admin verification.');
      setCheckout(null);
      setTxNumber('');
      setReceiptFile(null);
      await loadLive();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const lic = detail.licence;
  return (
    <section aria-label="Partner licence and billing" className="space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-75">
          PARTNER PORTAL LICENCE · {detail.organization.name}
        </p>
        <h1 className="text-2xl font-bold mt-1">Partner Licence &amp; Billing</h1>
        <p className="text-sm opacity-80 mt-1">
          Survivors never pay, directory listing is always free, and there are zero ads or referral
          commissions.
        </p>
      </header>

      {error && (
        <p className="rounded border border-[#8c3b32] bg-[#8c3b32]/15 p-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {statusMsg && (
        <p className="rounded border border-[#1b4332] bg-[#1b4332]/15 p-3 text-sm" role="status">
          {statusMsg}
        </p>
      )}

      {lic && lic.renewalReminder !== 'none' && (
        <div className="rounded border border-[#9a6b12] bg-[#9a6b12]/15 p-3 text-sm" role="status">
          {lic.renewalReminder === 'expired'
            ? 'Your licence has expired. Existing case data remains readable; renew below to unlock all features.'
            : `Renewal reminder: ${lic.daysRemaining} days remaining before your licence expires.`}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold uppercase opacity-75">Current Plan</p>
          <p className="text-xl font-bold mt-1">{lic?.planName ?? 'None'}</p>
          <p className="text-sm opacity-80 mt-1">
            {lic ? `${lic.yearlyPriceEtb.toLocaleString()} ETB / yr` : 'Select a plan below'}
          </p>
        </Card>

        <Card>
          <p className="text-xs font-semibold uppercase opacity-75">Licence Status</p>
          <p className="mt-2">
            <span
              className={`inline-block rounded px-2.5 py-1 text-xs font-semibold uppercase ${statusBadgeClass(
                lic?.status ?? 'none',
              )}`}
            >
              {(lic?.status ?? 'none').replace('_', ' ')}
            </span>
          </p>
          <p className="text-xs opacity-75 mt-2">
            {lic?.endsAt ? `Valid until ${lic.endsAt.slice(0, 10)}` : 'Not yet activated'}
          </p>
        </Card>

        <Card>
          <p className="text-xs font-semibold uppercase opacity-75">Active Features</p>
          <p className="text-2xl font-bold mt-1">
            {detail.features.filter((f) => f.enabled).length} / {detail.features.length}
          </p>
          <p className="text-xs opacity-75 mt-1">Entitlements unlocked by licence</p>
        </Card>
      </div>

      <Card>
        <h2 className="text-lg font-semibold mb-3">Feature Entitlements</h2>
        <div className="grid gap-2 md:grid-cols-2">
          {detail.features.map((f) => (
            <div
              key={f.key}
              className="flex items-center justify-between rounded border p-3 text-sm"
            >
              <div>
                <strong>{f.name}</strong>
                <div className="text-xs opacity-75">{f.description}</div>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-xs font-semibold ${
                  f.enabled ? 'bg-[#1b4332] text-white' : 'bg-[#6b2d26] text-white'
                }`}
              >
                {f.enabled ? 'Active' : 'Locked'}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold mb-3">Pay / Renew Yearly Licence</h2>
        <div className="grid gap-3 md:grid-cols-3 mb-3">
          <select
            aria-label="Select plan"
            className="org-input"
            value={selectedPlanId}
            onChange={(e) => setSelectedPlanId(e.target.value)}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.yearlyPriceEtb.toLocaleString()} ETB / yr
              </option>
            ))}
          </select>

          <select
            aria-label="Select payment method"
            className="org-input"
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          >
            <option value="telebirr">Telebirr (Mobile Money)</option>
            <option value="bank_transfer">Bank Transfer (CBE / Awash / Dashen)</option>
            <option value="gateway">Ethiopian Gateway (Chapa-compatible)</option>
          </select>

          <Button type="button" onClick={() => void handleStartCheckout()}>
            Proceed to Checkout
          </Button>
        </div>

        {checkout && checkout.initiation.nextAction === 'mock_checkout' && (
          <div className="rounded border p-4 space-y-3 mt-3">
            <p className="text-sm font-semibold">
              Simulated {method.toUpperCase()} Checkout (Mock Mode)
            </p>
            <p className="text-sm opacity-85">
              {checkout.initiation.pushPrompt ?? checkout.initiation.instructions}
            </p>
            <p className="text-xs opacity-75">
              Amount: <strong>{checkout.amountEtb.toLocaleString()} ETB</strong> · Reference:{' '}
              <code>{checkout.initiation.providerReference}</code>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void handleMockOutcome('paid')}>
                Simulate Payment Success
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void handleMockOutcome('failed')}
              >
                Simulate Payment Fail
              </Button>
            </div>
          </div>
        )}

        {checkout && checkout.initiation.nextAction === 'bank_instructions' && (
          <div className="rounded border p-4 space-y-3 mt-3">
            <p className="text-sm font-semibold">Bank Transfer Instructions</p>
            <p className="text-sm">{checkout.initiation.instructions}</p>
            {checkout.bankAccounts && (
              <ul className="text-sm space-y-1">
                {checkout.bankAccounts.map((b) => (
                  <li key={b.id}>
                    <strong>{b.bankName}</strong> · {b.accountName} · Acc:{' '}
                    <code>{b.accountNumber}</code> ({b.branch})
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={(e) => void handleBankUpload(e)} className="grid gap-3 md:grid-cols-3">
              <input
                className="org-input"
                placeholder="Bank transaction number"
                required
                value={txNumber}
                onChange={(e) => setTxNumber(e.target.value)}
              />
              <input
                className="org-input"
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
              />
              <input
                aria-label="Upload transfer receipt"
                type="file"
                accept="image/png,image/jpeg,application/pdf"
                required
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              <div className="md:col-span-3">
                <Button type="submit">Submit Receipt for Admin Verification</Button>
              </div>
            </form>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold mb-3">Payment History</h2>
        {detail.payments.length === 0 ? (
          <p className="text-sm opacity-75">No payment attempts yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Reference</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {detail.payments.map((p) => (
                  <tr key={p.id} className="border-b last:border-b-0">
                    <td className="py-2 pr-3">{p.createdAt.slice(0, 10)}</td>
                    <td className="py-2 pr-3">{p.planName}</td>
                    <td className="py-2 pr-3">{p.method}</td>
                    <td className="py-2 pr-3">{p.amountEtb.toLocaleString()} ETB</td>
                    <td className="py-2 pr-3">
                      <code>{p.providerReference}</code>
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(
                          p.status,
                        )}`}
                      >
                        {p.status.replace('_', ' ')}
                      </span>
                      {p.rejectionReason && (
                        <div className="text-xs opacity-75 mt-0.5">{p.rejectionReason}</div>
                      )}
                    </td>
                    <td className="py-2">
                      {p.status === 'paid' && isLiveOrg && (
                        <a
                          className="underline text-xs font-semibold"
                          href={licensingApi.getReceiptPdfUrl(p.providerReference)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Download PDF
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}
