import type { StaffProfile } from '@safe-path/shared';
import { Badge, Button, Card, Eyebrow } from '@safe-path/ui';
import { type FormEvent, useState } from 'react';
import {
  createDemoConsultant,
  listDemoConsultants,
  toggleDemoAccountActive,
  type DemoAccount,
} from '../lib/demoAccounts.js';
import { portalApi } from '../lib/portalApi.js';
import { FeatureLockedBanner, useOrgFeatureGate } from '../lib/useFeature.js';

export function ManageConsultants({ staff }: { staff: StaffProfile }) {
  const { allowed } = useOrgFeatureGate(staff, 'consultant_desk');
  const [consultants, setConsultants] = useState<DemoAccount[]>(() =>
    listDemoConsultants(staff.serviceId),
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [specialty, setSpecialty] = useState('Trauma Listening & 72h Care');
  const [statusMsg, setStatusMsg] = useState('');

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    if (!name.trim() || !email.trim() || password.length < 6) return;

    const created = createDemoConsultant({
      name,
      email,
      password,
      serviceId: staff.serviceId,
      specialty,
    });

    // Also attempt syncing to live API when available; demo store already persists locally
    await portalApi
      .createAdminUser({
        email: created.email,
        role: 'counsellor',
        serviceId: staff.serviceId,
        password,
      })
      .catch(() => undefined);

    setConsultants(listDemoConsultants(staff.serviceId));
    setName('');
    setEmail('');
    setPassword('');
    setStatusMsg(
      `Created volunteer consultant ${created.email}. They can now sign in on the portal login page.`,
    );
  }

  if (!allowed) {
    return <FeatureLockedBanner featureLabel="Consultant Desk" />;
  }

  return (
    <div className="grid min-w-0 gap-5">
      <header className="rounded-[18px] border border-[#c2d6c8] bg-[#dfeae2] p-5">
        <Eyebrow>Organization Team</Eyebrow>
        <h1 className="mt-1 font-display text-2xl text-[#1c261e]">Volunteer Consultants</h1>
        <p className="mt-1 text-sm text-[#6c7268]">
          Create volunteer consultant accounts under your organization and manage their status.
        </p>
      </header>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="org-portal-card bg-white p-5">
          <h2 className="mb-3 font-display text-lg text-[#1c261e]">Add volunteer consultant</h2>
          <form className="grid min-w-0 gap-3" onSubmit={(e) => void handleCreate(e)}>
            <label className="grid min-w-0 gap-1">
              <span>Full name</span>
              <input
                type="text"
                required
                className="org-input"
                placeholder="e.g. Tigist Kebede"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="grid min-w-0 gap-1">
              <span>Login email</span>
              <input
                type="email"
                required
                className="org-input"
                placeholder="tigist@kokeb.demo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="grid min-w-0 gap-1">
              <span>Password (min 6 chars)</span>
              <input
                type="text"
                required
                minLength={6}
                className="org-input"
                placeholder="Consultant password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label className="grid min-w-0 gap-1">
              <span>Support focus area</span>
              <input
                type="text"
                className="org-input"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              />
            </label>
            <Button type="submit">Create volunteer consultant</Button>
          </form>
          {statusMsg && (
            <p role="status" className="mt-3 text-sm font-medium text-[#1b4332]">
              {statusMsg}
            </p>
          )}
        </Card>

        <Card className="org-portal-card bg-white p-5">
          <h2 className="mb-3 font-display text-lg text-[#1c261e]">
            Registered consultants ({consultants.length})
          </h2>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Focus</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {consultants.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td className="font-mono text-xs">{c.email}</td>
                    <td>{c.specialty ?? 'General support'}</td>
                    <td>
                      <Badge tone={c.active ? 'info' : 'danger'}>
                        {c.active ? 'active' : 'paused'}
                      </Badge>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="org-btn-secondary"
                        onClick={() => {
                          toggleDemoAccountActive(c.id);
                          setConsultants(listDemoConsultants(staff.serviceId));
                        }}
                      >
                        {c.active ? 'Pause' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
