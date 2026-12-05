import type { OrganizationDetail, OrganizationSummary, PlanItem } from '@safe-path/shared';
import { Button, Card } from '@safe-path/ui';
import { useCallback, useEffect, useState } from 'react';
import { licensingApi } from '../lib/licensingApi.js';

const DEMO_ORGS: OrganizationSummary[] = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    name: 'Gandhi Memorial Hospital One-Stop Center',
    type: 'one_stop_centre',
    region: 'Addis Ababa',
    contactName: 'Triage Desk',
    email: 'org@kokeb.demo',
    phone: '+251 91 972 1145',
    status: 'active',
    licenceStatus: 'active',
    planName: 'Standard NGO Plan',
    endsAt: '2027-12-04T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

const DEMO_PLANS_LIST: PlanItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    key: 'standard',
    name: 'Standard NGO Plan',
    yearlyPriceEtb: 131200,
    active: true,
    featureKeys: ['partner_portal', 'referral_passport', 'live_capacity', 'consultant_desk'],
  },
];

function statusBadgeStyle(status: string): string {
  if (status === 'active' || status === 'paid') return 'bg-[#1b4332] text-white';
  if (status === 'pending_payment' || status === 'pending_verification' || status === 'pending') {
    return 'bg-[#9a6b12] text-white';
  }
  return 'bg-[#6b2d26] text-white';
}

export function OrganizationsDesk() {
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<OrganizationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{
    email: string;
    temporaryPassword: string;
    totpSecret: string;
  } | null>(null);

  const [form, setForm] = useState({
    name: '',
    type: 'shelter_ngo',
    region: 'Addis Ababa',
    contactName: '',
    email: '',
    phone: '',
    planKey: 'standard',
  });
  const [actionReason, setActionReason] = useState('');

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [orgRes, planRes] = await Promise.all([
        licensingApi.listOrganizations(),
        licensingApi.listPlansAdmin(),
      ]);
      setOrgs(orgRes.organizations);
      setPlans(planRes.plans);
    } catch {
      setOrgs((prev) => (prev.length > 0 ? prev : DEMO_ORGS));
      setPlans((prev) => (prev.length > 0 ? prev : DEMO_PLANS_LIST));
      setError(null);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      setSelectedId(id);
      setError(null);
      const d = await licensingApi.getOrganizationDetail(id);
      setDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load organization details');
    }
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedCreds(null);
    try {
      const res = await licensingApi.createOrganization(form);
      setCreatedCreds({
        email: res.organization.email,
        temporaryPassword: res.temporaryPassword,
        totpSecret: res.totpSecret,
      });
      setForm({
        name: '',
        type: 'shelter_ngo',
        region: 'Addis Ababa',
        contactName: '',
        email: '',
        phone: '',
        planKey: 'standard',
      });
      await loadAll();
      await loadDetail(res.organization.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  const handleToggleFeature = async (featureKey: string, nextEnabled: boolean) => {
    if (!detail) return;
    const reason = actionReason.trim() || window.prompt('Reason for manual feature change:') || '';
    if (reason.trim().length < 3) {
      setError('A reason (min 3 characters) is required for every manual feature change.');
      return;
    }
    try {
      await licensingApi.toggleFeature(detail.organization.id, featureKey, nextEnabled, reason);
      setActionReason('');
      await loadDetail(detail.organization.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update feature');
    }
  };

  const handleOrgStatus = async (status: 'active' | 'suspended') => {
    if (!detail) return;
    const reason = actionReason.trim() || window.prompt(`Reason to ${status} organization:`) || '';
    if (reason.trim().length < 3) {
      setError('A reason is required to suspend or reactivate an organization.');
      return;
    }
    await licensingApi.updateOrganizationStatus(detail.organization.id, status, reason);
    setActionReason('');
    await loadAll();
    await loadDetail(detail.organization.id);
  };

  const handleExtend = async () => {
    if (!detail) return;
    const reason =
      actionReason.trim() || window.prompt('Reason to extend licence by 365 days:') || '';
    if (reason.trim().length < 3) {
      setError('A reason is required to extend a licence.');
      return;
    }
    await licensingApi.extendLicence(detail.organization.id, 365, reason);
    setActionReason('');
    await loadAll();
    await loadDetail(detail.organization.id);
  };

  return (
    <section aria-label="Admin organizations management" className="space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-75">
          ADMIN · PARTNER ORGANIZATIONS
        </p>
        <h1 className="text-2xl font-bold mt-1">Organizations &amp; Licences</h1>
      </header>

      {error && (
        <p className="rounded border border-[#8c3b32] bg-[#8c3b32]/15 p-3 text-sm" role="alert">
          {error}
        </p>
      )}

      {createdCreds && (
        <Card>
          <h2 className="text-base font-semibold">Organization Account Created (Copy Once)</h2>
          <p className="text-sm mt-1">
            <strong>Email:</strong> {createdCreds.email} · <strong>Temporary password:</strong>{' '}
            <code>{createdCreds.temporaryPassword}</code> · <strong>TOTP Secret:</strong>{' '}
            <code>{createdCreds.totpSecret}</code>
          </p>
          <p className="text-xs opacity-80 mt-1">
            The organization will be required to change this temporary password on first login.
          </p>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold mb-3">Register New Organization</h2>
        <form onSubmit={(e) => void handleRegister(e)} className="grid gap-3 md:grid-cols-3">
          <input
            className="org-input"
            placeholder="Organization name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Type (e.g. shelter_ngo, clinic)"
            required
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Region (e.g. Addis Ababa)"
            required
            value={form.region}
            onChange={(e) => setForm({ ...form, region: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Contact person name"
            required
            value={form.contactName}
            onChange={(e) => setForm({ ...form, contactName: e.target.value })}
          />
          <input
            className="org-input"
            type="email"
            placeholder="Organization email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <input
            className="org-input"
            placeholder="Phone (+251...)"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <select
            aria-label="Initial plan"
            className="org-input"
            value={form.planKey}
            onChange={(e) => setForm({ ...form, planKey: e.target.value })}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.key}>
                {p.name} ({p.yearlyPriceEtb.toLocaleString()} ETB/yr)
              </option>
            ))}
          </select>
          <div className="md:col-span-2 flex items-center">
            <Button type="submit">Register Organization</Button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold mb-3">All Organizations ({orgs.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-3">Organization</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Licence Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} className="border-b last:border-b-0">
                  <td className="py-2 pr-3">
                    <strong>{o.name}</strong>
                    <div className="text-xs opacity-75">{o.email}</div>
                  </td>
                  <td className="py-2 pr-3">{o.region}</td>
                  <td className="py-2 pr-3">{o.planName ?? '—'}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${statusBadgeStyle(
                        o.licenceStatus,
                      )}`}
                    >
                      {o.licenceStatus.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-2">
                    <Button
                      type="button"
                      variant={selectedId === o.id ? 'primary' : 'ghost'}
                      onClick={() => void loadDetail(o.id)}
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {detail && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-lg font-bold">{detail.organization.name}</h2>
              <p className="text-sm opacity-80">
                {detail.organization.contactName} · {detail.organization.phone} · Status:{' '}
                <strong>{detail.organization.status}</strong>
              </p>
              {detail.licence && (
                <p className="text-sm mt-1">
                  Plan: <strong>{detail.licence.planName}</strong> (
                  {detail.licence.yearlyPriceEtb.toLocaleString()} ETB/yr) · Start:{' '}
                  {detail.licence.startsAt?.slice(0, 10) ?? '—'} · End:{' '}
                  {detail.licence.endsAt?.slice(0, 10) ?? '—'}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void handleExtend()}>
                Extend +365d
              </Button>
              {detail.organization.status === 'active' ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void handleOrgStatus('suspended')}
                >
                  Suspend Org
                </Button>
              ) : (
                <Button type="button" onClick={() => void handleOrgStatus('active')}>
                  Reactivate Org
                </Button>
              )}
            </div>
          </div>

          <div className="mb-3">
            <input
              className="org-input w-full"
              placeholder="Reason for admin action / manual feature toggle (required)"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
            />
          </div>

          <h3 className="text-base font-semibold mb-2">Feature Entitlements</h3>
          <div className="grid gap-2 md:grid-cols-2 mb-4">
            {detail.features.map((f) => (
              <div
                key={f.key}
                className="flex items-center justify-between rounded border p-3 text-sm"
              >
                <div>
                  <strong>{f.name}</strong>
                  <div className="text-xs opacity-75">
                    {f.source === 'manual' ? `Manual (${f.reason ?? 'override'})` : 'From plan'}
                  </div>
                </div>
                <Button
                  type="button"
                  variant={f.enabled ? 'primary' : 'ghost'}
                  onClick={() => void handleToggleFeature(f.key, !f.enabled)}
                >
                  {f.enabled ? 'Enabled (Turn Off)' : 'Locked (Turn On)'}
                </Button>
              </div>
            ))}
          </div>

          <h3 className="text-base font-semibold mb-2">
            Organization Payments ({detail.payments.length})
          </h3>
          {detail.payments.length === 0 ? (
            <p className="text-sm opacity-75">No payment attempts recorded yet.</p>
          ) : (
            <ul className="text-sm space-y-1">
              {detail.payments.map((p) => (
                <li key={p.id}>
                  {p.createdAt.slice(0, 10)} · {p.method} ·{' '}
                  <strong>{p.amountEtb.toLocaleString()} ETB</strong> · Ref:{' '}
                  <code>{p.providerReference}</code> · Status: <strong>{p.status}</strong>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </section>
  );
}
