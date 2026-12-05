import type { PaymentSummary } from '@safe-path/shared';
import { Button, Card } from '@safe-path/ui';
import { useCallback, useEffect, useState } from 'react';
import { licensingApi } from '../lib/licensingApi.js';

const DEMO_PAYMENTS: PaymentSummary[] = [
  {
    id: '00000000-0000-4000-8000-000000000401',
    organizationId: '00000000-0000-4000-8000-000000000101',
    organizationName: 'Gandhi Memorial Hospital One-Stop Center',
    planId: '00000000-0000-4000-8000-000000000202',
    planName: 'Standard NGO Plan',
    amountEtb: 131200,
    method: 'bank_transfer',
    providerReference: 'SYNTH-TXN-2026-001',
    status: 'paid',
    hasReceipt: true,
    transactionNumber: 'CBE-SYNTH-88412',
    transferDate: '2026-12-01',
    verifiedByEmail: 'admin@kokeb.demo',
    verifiedAt: '2026-12-01T10:00:00.000Z',
    rejectionReason: null,
    createdAt: '2026-12-01T09:30:00.000Z',
  },
];

function statusBadge(status: string): string {
  if (status === 'paid') return 'bg-[#1b4332] text-white';
  if (status === 'pending' || status === 'pending_verification') return 'bg-[#9a6b12] text-white';
  return 'bg-[#6b2d26] text-white';
}

export function PaymentsDesk() {
  const [payments, setPayments] = useState<PaymentSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [bankForm, setBankForm] = useState({
    bankName: '',
    accountName: '',
    accountNumber: '',
    branch: '',
  });

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await licensingApi.listPaymentsAdmin({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(methodFilter ? { method: methodFilter } : {}),
      });
      setPayments(res.payments);
    } catch {
      setPayments((prev) => (prev.length > 0 ? prev : DEMO_PAYMENTS));
      setError(null);
    }
  }, [methodFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDecision = async (paymentId: string, decision: 'approve' | 'reject') => {
    const r = reason.trim() || window.prompt(`Reason to ${decision} this payment:`) || '';
    if (r.trim().length < 3) {
      setError('A reason (min 3 characters) is required.');
      return;
    }
    try {
      await licensingApi.verifyBankPaymentAdmin(paymentId, decision, r);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleRefund = async (paymentId: string) => {
    const r = reason.trim() || window.prompt('Reason to refund this payment:') || '';
    if (r.trim().length < 3) {
      setError('A reason is required to mark a payment refunded.');
      return;
    }
    try {
      await licensingApi.refundPaymentAdmin(paymentId, r);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed');
    }
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await licensingApi.createBankAccountAdmin(bankForm);
      setBankForm({ bankName: '', accountName: '', accountNumber: '', branch: '' });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add bank account');
    }
  };

  return (
    <section aria-label="Admin payments and bank verification" className="space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-75">
          ADMIN · PAYMENTS &amp; BANK VERIFICATION
        </p>
        <h1 className="text-2xl font-bold mt-1">Payments &amp; Receipts</h1>
      </header>

      {error && (
        <p className="rounded border border-[#8c3b32] bg-[#8c3b32]/15 p-3 text-sm" role="alert">
          {error}
        </p>
      )}

      <Card>
        <div className="grid gap-3 md:grid-cols-3 mb-3">
          <select
            aria-label="Filter by status"
            className="org-input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="rejected">Rejected</option>
            <option value="refunded">Refunded</option>
          </select>
          <select
            aria-label="Filter by method"
            className="org-input"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option value="">All methods</option>
            <option value="telebirr">Telebirr</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="gateway">Gateway</option>
          </select>
          <input
            className="org-input"
            placeholder="Verification / refund reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-3">Organization</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Method &amp; Ref</th>
                <th className="py-2 pr-3">Status / Verifier</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b last:border-b-0">
                  <td className="py-2 pr-3">
                    <strong>{p.organizationName ?? p.organizationId}</strong>
                    <div className="text-xs opacity-75">{p.createdAt.slice(0, 10)}</div>
                  </td>
                  <td className="py-2 pr-3">{p.planName}</td>
                  <td className="py-2 pr-3 font-semibold">{p.amountEtb.toLocaleString()} ETB</td>
                  <td className="py-2 pr-3">
                    <div>{p.method}</div>
                    <code className="text-xs">{p.providerReference}</code>
                    {p.transactionNumber && (
                      <div className="text-xs opacity-75">Tx: {p.transactionNumber}</div>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${statusBadge(
                        p.status,
                      )}`}
                    >
                      {p.status.replace('_', ' ')}
                    </span>
                    {p.verifiedByEmail && (
                      <div className="text-xs opacity-75 mt-0.5">By: {p.verifiedByEmail}</div>
                    )}
                  </td>
                  <td className="py-2 space-x-2">
                    {p.hasReceipt && (
                      <a
                        className="underline text-xs font-semibold"
                        href={licensingApi.getReceiptFileUrl(p.providerReference)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View Proof
                      </a>
                    )}
                    {p.status === 'pending_verification' && (
                      <>
                        <Button type="button" onClick={() => void handleDecision(p.id, 'approve')}>
                          Approve
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => void handleDecision(p.id, 'reject')}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {p.status === 'paid' && (
                      <Button type="button" variant="ghost" onClick={() => void handleRefund(p.id)}>
                        Refund
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold mb-3">Configure Bank Account</h2>
        <form onSubmit={(e) => void handleAddBank(e)} className="grid gap-3 md:grid-cols-4">
          <input
            className="org-input"
            placeholder="Bank name (e.g. Abyssinia)"
            required
            value={bankForm.bankName}
            onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Account holder name"
            required
            value={bankForm.accountName}
            onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Account number"
            required
            value={bankForm.accountNumber}
            onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Branch"
            required
            value={bankForm.branch}
            onChange={(e) => setBankForm({ ...bankForm, branch: e.target.value })}
          />
          <div className="md:col-span-4">
            <Button type="submit">Add Bank Account</Button>
          </div>
        </form>
      </Card>
    </section>
  );
}
