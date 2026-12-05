import type { Service, ServiceType, StaffAdminUserSummary, StaffRole } from '@safe-path/shared';
import { Badge, Button, Card, Eyebrow } from '@safe-path/ui';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  createDemoConsultant,
  createDemoOrganization,
  listDemoAccounts,
  listDemoOrganizations,
  toServiceFallbackList,
  type DemoAccount,
} from '../lib/demoAccounts.js';
import { portalApi } from '../lib/portalApi.js';

const ROLES: readonly StaffRole[] = [
  'counsellor',
  'nurse',
  'shelter_coordinator',
  'legal_officer',
  'responder',
  'admin',
];

const SERVICE_TYPES: readonly ServiceType[] = [
  'one_stop_centre',
  'health_facility',
  'shelter',
  'specialised_police_unit',
  'free_legal_aid',
  'psychosocial',
  'hotline',
  'livelihood',
];

export function AdminDesk() {
  const [users, setUsers] = useState<StaffAdminUserSummary[]>([]);
  const [services, setServices] = useState<Service[]>(() => toServiceFallbackList());
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>(() => listDemoAccounts());

  // Create Volunteer / Staff state
  const [volName, setVolName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('counsellor');
  const [serviceId, setServiceId] = useState(() => listDemoOrganizations()[0]?.id ?? 'gandhi-osc');
  const [password, setPassword] = useState('');
  const [totpProvisioned, setTotpProvisioned] = useState<{
    email: string;
    totpSecret: string;
    otpauthUri: string;
  } | null>(null);

  // Create Organization state
  const [newSvcId, setNewSvcId] = useState('');
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcType, setNewSvcType] = useState<ServiceType>('one_stop_centre');
  const [newSvcRegion, setNewSvcRegion] = useState('Addis Ababa');
  const [newSvcPhone, setNewSvcPhone] = useState('');
  const [newOrgEmail, setNewOrgEmail] = useState('');
  const [newOrgPassword, setNewOrgPassword] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setError('');
    setDemoAccounts(listDemoAccounts());
    try {
      const [uRes, sRes] = await Promise.all([
        portalApi.listAdminUsers(),
        portalApi.listServices(),
      ]);
      setUsers(uRes.items);
      if (sRes.items.length > 0) {
        setServices(sRes.items);
        setServiceId((prev) => prev || sRes.items[0]!.id);
      }
    } catch {
      // Offline/demo fallback uses seeded + locally created orgs and accounts
      setServices(toServiceFallbackList());
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateUser(event: FormEvent) {
    event.preventDefault();
    setError('');
    setStatusMessage('');
    setTotpProvisioned(null);

    const createdDemo = createDemoConsultant({
      name: volName.trim() || email.split('@')[0] || 'Volunteer Consultant',
      email,
      password,
      serviceId: serviceId || 'gandhi-osc',
      specialty: role === 'counsellor' ? 'Volunteer Consultant' : role,
    });
    setDemoAccounts(listDemoAccounts());

    try {
      const res = await portalApi.createAdminUser({
        email: email.trim(),
        role,
        serviceId,
        password,
      });
      setTotpProvisioned({
        email: res.user.email,
        totpSecret: res.totpSecret,
        otpauthUri: res.otpauthUri,
      });
      await loadAll();
    } catch {
      // Keep demo account stored locally
    }

    setVolName('');
    setEmail('');
    setPassword('');
    setStatusMessage(`Created volunteer/staff account ${createdDemo.email} (${serviceId}).`);
  }

  async function handleCreateService(event: FormEvent) {
    event.preventDefault();
    setError('');
    setStatusMessage('');

    const slug = (newSvcId.trim() || newSvcName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    createDemoOrganization({
      id: slug,
      name: newSvcName.trim(),
      region: newSvcRegion.trim(),
      phone: newSvcPhone.trim(),
      type: newSvcType,
      loginEmail: newOrgEmail.trim() || `${slug}@kokeb.demo`,
      loginPassword: newOrgPassword || 'Org12345!',
    });

    try {
      await portalApi.createAdminService({
        id: slug,
        type: newSvcType,
        names: {
          en: newSvcName.trim(),
          am: newSvcName.trim(),
          om: newSvcName.trim(),
          ti: newSvcName.trim(),
        },
        region: newSvcRegion.trim(),
        zone: newSvcRegion.trim(),
        woreda: 'Woreda 01',
        landmark: 'Partner intake desk',
        phone_public: newSvcPhone.trim(),
        hours: '24/7',
        languages: ['en', 'am'],
        female_staff: true,
        accessibility: [],
        capacity_status: 'available',
        source: 'ORG_ADMIN',
        synthetic: false,
        content_ids: [],
        verified: true,
      });
    } catch {
      // Offline demo fallback already saved the organization locally
    }

    const createdEmail = (newOrgEmail.trim() || `${slug}@kokeb.demo`).toLowerCase();
    setNewSvcId('');
    setNewSvcName('');
    setNewSvcPhone('');
    setNewOrgEmail('');
    setNewOrgPassword('');
    setServices(toServiceFallbackList());
    setDemoAccounts(listDemoAccounts());
    setStatusMessage(`Created organization "${newSvcName.trim()}" with login ${createdEmail}.`);
  }

  async function toggleVerify(svc: Service) {
    setError('');
    try {
      await portalApi.updateAdminService(svc.id, {
        verified: !svc.verified_by,
        ...(svc.synthetic ? { synthetic: false } : {}),
      });
      await loadAll();
    } catch {
      // Ignore offline toggle failure
    }
  }

  return (
    <div className="grid min-w-0 gap-6">
      <header className="rounded-[18px] border border-[#cbd5e1] bg-[#f1f5f9] p-5">
        <Eyebrow>Admin Console</Eyebrow>
        <h1 className="mt-1 font-display text-2xl text-[#1c261e]">
          Organizations &amp; Volunteer Consultants
        </h1>
        <p className="mt-1 text-sm text-[#6c7268]">
          Create partner organizations and volunteer consultant accounts directly from one place.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Organizations
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">{services.length}</p>
        </div>
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Volunteer consultants
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">
            {demoAccounts.filter((a) => a.role === 'counsellor').length +
              users.filter((u) => u.role === 'counsellor').length}
          </p>
        </div>
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Verified centers
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">
            {services.filter((s) => Boolean(s.verified_by)).length}
          </p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[#9e3b33]">
          {error}
        </p>
      ) : null}

      {statusMessage ? (
        <p
          role="status"
          className="rounded-[12px] border border-[#b8d8cc] bg-[#eaf4f0] px-4 py-2.5 text-sm font-medium text-[#1b4332]"
        >
          {statusMessage}
        </p>
      ) : null}

      {totpProvisioned ? (
        <Card className="grid gap-2 bg-white">
          <Badge tone="warning">Save once — TOTP authenticator secret</Badge>
          <p className="text-sm">
            Account: <strong>{totpProvisioned.email}</strong>
          </p>
          <p className="font-mono text-sm">Secret: {totpProvisioned.totpSecret}</p>
        </Card>
      ) : null}

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Card className="org-portal-card bg-white p-5">
          <h2 className="mb-3 font-display text-xl text-[#1c261e]">Create organization account</h2>
          <form className="grid min-w-0 gap-3" onSubmit={(e) => void handleCreateService(e)}>
            <input
              type="text"
              required
              placeholder="Organization name (e.g. Selam Women Center)"
              className="org-input"
              value={newSvcName}
              onChange={(e) => {
                setNewSvcName(e.target.value);
                if (!newSvcId) {
                  setNewOrgEmail(
                    `${e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, '')}@kokeb.demo`,
                  );
                }
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                pattern="[a-z0-9-]*"
                placeholder="ID slug (optional)"
                className="org-input"
                value={newSvcId}
                onChange={(e) => setNewSvcId(e.target.value.toLowerCase())}
              />
              <select
                className="org-input"
                aria-label="Organization type"
                value={newSvcType}
                onChange={(e) => setNewSvcType(e.target.value as ServiceType)}
              >
                {SERVICE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Region (e.g. Addis Ababa)"
                className="org-input"
                value={newSvcRegion}
                onChange={(e) => setNewSvcRegion(e.target.value)}
              />
              <input
                type="text"
                required
                placeholder="Public helpline / phone"
                className="org-input"
                value={newSvcPhone}
                onChange={(e) => setNewSvcPhone(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="email"
                required
                placeholder="Org login email (e.g. selam@kokeb.demo)"
                className="org-input"
                value={newOrgEmail}
                onChange={(e) => setNewOrgEmail(e.target.value)}
              />
              <input
                type="text"
                required
                minLength={6}
                placeholder="Org login password"
                className="org-input"
                value={newOrgPassword}
                onChange={(e) => setNewOrgPassword(e.target.value)}
              />
            </div>
            <Button type="submit">Create organization</Button>
          </form>
        </Card>

        <Card className="org-portal-card bg-white p-5">
          <h2 className="mb-3 font-display text-xl text-[#1c261e]">Create volunteer consultant</h2>
          <form className="grid min-w-0 gap-3" onSubmit={(e) => void handleCreateUser(e)}>
            <input
              type="text"
              placeholder="Consultant full name (e.g. Meron A.)"
              className="org-input"
              value={volName}
              onChange={(e) => setVolName(e.target.value)}
            />
            <input
              type="email"
              required
              placeholder="Consultant login email (e.g. meron@kokeb.demo)"
              className="org-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                className="org-input"
                aria-label="Consultant role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r === 'counsellor' ? 'Volunteer Consultant (counsellor)' : r}
                  </option>
                ))}
              </select>
              <select
                className="org-input"
                aria-label="Assigned organization"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.names.en}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              minLength={6}
              placeholder="Password (min 6 chars)"
              className="org-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit">Create volunteer account</Button>
          </form>
        </Card>
      </div>

      <section>
        <h2 className="mb-2 font-display text-xl">
          Accounts &amp; Volunteer Consultants ({demoAccounts.length + users.length})
        </h2>
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Name / Email</th>
                <th>Role</th>
                <th>Organization</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {demoAccounts.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.name}</strong>
                    <div className="font-mono text-xs text-[#6c7268]">{a.email}</div>
                  </td>
                  <td>{a.role === 'counsellor' ? 'Volunteer Consultant' : a.role}</td>
                  <td>{a.serviceId}</td>
                  <td>
                    <Badge tone={a.active ? 'info' : 'danger'}>
                      {a.active ? 'active' : 'paused'}
                    </Badge>
                  </td>
                </tr>
              ))}
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-mono text-xs">{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.serviceId}</td>
                  <td>
                    <Badge tone={u.active ? 'info' : 'danger'}>
                      {u.active ? 'active' : 'disabled'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-display text-xl">Organizations ({services.length})</h2>
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>Region</th>
                <th>Verification</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-xs">{s.id}</td>
                  <td>{s.names.en}</td>
                  <td>{s.type}</td>
                  <td>{s.region}</td>
                  <td>
                    <Badge tone={s.verified_by ? 'info' : 'warning'}>
                      {s.verified_by ? 'Verified' : 'Pending'}
                    </Badge>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="org-btn-secondary"
                      onClick={() => void toggleVerify(s)}
                    >
                      {s.verified_by ? 'Revoke' : 'Verify'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
