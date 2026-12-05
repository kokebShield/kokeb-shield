import type { StaffProfile } from '@safe-path/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PortalApp } from './App.js';
import { OrganizationsDesk } from './admin/OrganizationsDesk.js';
import { PaymentsDesk } from './admin/PaymentsDesk.js';
import { PlansDesk } from './admin/PlansDesk.js';
import { Alerts } from './alerts/Alerts.js';
import { Audit } from './audit/Audit.js';
import { Capacity } from './capacity/Capacity.js';
import { Gaps } from './gaps/Gaps.js';
import { Intake } from './intake/Intake.js';
import { PortalShell } from './layout/PortalShell.js';
import { Referrals } from './referrals/Referrals.js';
import { UssdRoadmapCard } from './roadmap/UssdRoadmapCard.js';

describe('@safe-path/portal', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('enforces real login -> TOTP MFA and loads role-gated intake from API', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            mfaRequired: true,
            staff: {
              id: '1',
              serviceId: 'svc-synth-002',
              role: 'nurse',
              email: 'nurse@synthetic.local',
              mfaVerified: false,
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            staff: {
              id: '1',
              serviceId: 'svc-synth-002',
              role: 'nurse',
              email: 'nurse@synthetic.local',
              mfaVerified: true,
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [], total: 0, page: 1, limit: 50 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }),
      );

    render(<PortalApp skipSessionCheck />);
    expect(screen.getByText('Kokeb (ኮከብ) · Partner Portal')).toBeTruthy();
    expect(screen.getByText(/admin@kokeb\.demo/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy Admin email' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy Admin password' })).toBeTruthy();

    // Eye button reveals hidden login password
    const pwInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(pwInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pwInput.type).toBe('text');

    fireEvent.change(screen.getByLabelText('Staff email'), {
      target: { value: 'nurse@synthetic.local' },
    });
    fireEvent.change(pwInput, {
      target: { value: 'secret-pass-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await screen.findByLabelText('6-digit TOTP verification code');
    fireEvent.change(screen.getByLabelText('6-digit TOTP verification code'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify & enter desk' }));

    await waitFor(
      () => {
        expect(screen.getByText('Clinical intake & 72h PEP queue')).toBeTruthy();
        expect(screen.getByText('Clinical & 72h Emergency Checklist')).toBeTruthy();
        expect(screen.getByText('No clinical passports waiting in queue.')).toBeTruthy();
      },
      { timeout: 3000 },
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('renders distinct workspaces, navigation, and protocols per organization role', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0, page: 1, limit: 50 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const roleCases: Array<{
      staff: StaffProfile;
      portalTitle: string;
      heading: string;
      protocolTitle: string;
    }> = [
      {
        staff: {
          id: '2',
          serviceId: 'awsad-shelter',
          role: 'shelter_coordinator',
          email: 'awsad@synthetic.local',
          mfaVerified: true,
        },
        portalTitle: 'Safe Shelter Desk',
        heading: 'Safe-house placement & bed queue',
        protocolTitle: 'Safe Shelter Intake & OPSEC Checklist',
      },
      {
        staff: {
          id: '3',
          serviceId: 'ewla-legal',
          role: 'legal_officer',
          email: 'ewla@synthetic.local',
          mfaVerified: true,
        },
        portalTitle: 'Legal Aid & Protection Desk',
        heading: 'Legal aid & evidence intake docket',
        protocolTitle: 'Legal Representation & Evidence Checklist',
      },
      {
        staff: {
          id: '4',
          serviceId: 'setaweet',
          role: 'counsellor',
          email: 'setaweet@synthetic.local',
          mfaVerified: true,
        },
        portalTitle: 'Volunteer Consultant Desk',
        heading: 'Trauma support & follow-up requests',
        protocolTitle: 'Psychological First Aid (PFA) Guidelines',
      },
    ];

    for (const c of roleCases) {
      const { unmount } = render(
        <MemoryRouter>
          <PortalShell staff={c.staff} onExit={() => undefined} />
          <Intake staff={c.staff} refreshKey={0} />
        </MemoryRouter>,
      );
      expect(screen.getAllByText('Kokeb (ኮከብ)').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('SYNTHETIC DEMO DATA').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(c.heading)).toBeTruthy();
      expect(screen.getByText(c.protocolTitle)).toBeTruthy();
      unmount();
    }
  });

  it('routes Admin, Organization, and Volunteer Consultant demo credentials to 3 distinct dashboards', async () => {
    localStorage.clear();

    // 1. Admin demo login -> Admin Dashboard (creates both Organizations and Volunteer Consultants)
    const { unmount: unmountAdmin } = render(<PortalApp skipSessionCheck embedded />);
    fireEvent.change(screen.getByLabelText('Staff email'), {
      target: { value: 'admin@kokeb.demo' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Admin1234!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Organizations & Volunteer Consultants' }),
      ).toBeTruthy(),
    );
    expect(screen.getByRole('heading', { name: 'Create organization account' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Create volunteer consultant' })).toBeTruthy();
    unmountAdmin();

    // 2. Organization demo login -> Organization Dashboard with Volunteer Consultants management link
    const { unmount: unmountOrg } = render(<PortalApp skipSessionCheck embedded />);
    fireEvent.change(screen.getByLabelText('Staff email'), {
      target: { value: 'org@kokeb.demo' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Org12345!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByText('Clinical intake & 72h PEP queue')).toBeTruthy());
    expect(screen.getAllByText('Volunteer Consultants').length).toBeGreaterThanOrEqual(1);
    unmountOrg();

    // 3. Volunteer Consultant demo login -> Dedicated Consultant Desk
    render(<PortalApp skipSessionCheck embedded />);
    fireEvent.change(screen.getByLabelText('Staff email'), {
      target: { value: 'volunteer@kokeb.demo' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Vol12345!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByText('Support & Consultation Workspace')).toBeTruthy());
    expect(screen.getByText('Assigned consultations')).toBeTruthy();
  });

  it('loads Alerts, Gaps, Audit, Referrals & Capacity in demo mode with zero API error banners', async () => {
    const demoAdmin: StaffProfile = {
      id: 'demo-admin-1',
      serviceId: 'gandhi-osc',
      role: 'admin',
      email: 'admin@kokeb.demo',
      mfaVerified: true,
    };

    const { unmount } = render(
      <MemoryRouter>
        <Alerts staff={demoAdmin} refreshKey={0} />
        <Gaps staff={demoAdmin} />
        <Audit staff={demoAdmin} />
        <Referrals staff={demoAdmin} refreshKey={0} />
        <Capacity staff={demoAdmin} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Addis Ababa (Bole)')).toBeTruthy();
      expect(screen.getAllByText('< 5 (suppressed)').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('passport.issued')).toBeTruthy();
      expect(screen.getByText('Create warm referral')).toBeTruthy();
    });
    expect(screen.queryAllByRole('alert')).toHaveLength(0);

    // Interactive demo referral creation works offline without API errors
    fireEvent.click(screen.getByRole('button', { name: 'Create warm referral' }));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    unmount();
  });

  it('falls back seamlessly to synthetic fixtures on Admin Licensing & Payments desks when offline', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter>
        <OrganizationsDesk />
        <PlansDesk />
        <PaymentsDesk />
      </MemoryRouter>,
    );

    await waitFor(
      () => {
        expect(
          screen.getAllByText('Gandhi Memorial Hospital One-Stop Center').length,
        ).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Starter Partner Plan')).toBeTruthy();
        expect(screen.getByText(/CBE-SYNTH-88412/)).toBeTruthy();
      },
      { timeout: 3000 },
    );
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('steps through Portal USSD & Low-Bandwidth Roadmap simulator offline', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    render(<UssdRoadmapCard />);

    expect(screen.getByText('Screen 1 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /1\. Amharic/i }));
    expect(screen.getByText('Screen 2 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /1\. Nearest One-Stop Center/i }));
    await waitFor(() => {
      expect(screen.getByText('Screen 3 of 3')).toBeTruthy();
      expect(
        screen.getByText(
          /SIMULATED USSD PREVIEW — Requires Ethio telecom \/ Safaricom shortcode partnership for live deployment\./i,
        ),
      ).toBeTruthy();
    });
  });
});
