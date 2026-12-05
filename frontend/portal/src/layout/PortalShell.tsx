import type { StaffProfile, StaffRole, StaffStreamEvent } from '@safe-path/shared';
import { ThemeProvider } from '@safe-path/ui';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { KokebLogo } from '../components/KokebLogo.js';
import { portalApi } from '../lib/portalApi.js';
import { ROLE_DESK_CONFIG } from '../roleConfig.js';

interface NavLinkItem {
  to: string;
  key: keyof (typeof ROLE_DESK_CONFIG)[StaffRole]['navLabels'];
  fallbackLabel?: string;
  roles: readonly StaffRole[];
}

const ALL_LINKS: readonly NavLinkItem[] = [
  {
    to: '/admin',
    key: 'admin',
    roles: ['admin'],
  },
  {
    to: '/admin/organizations',
    key: 'organizations',
    fallbackLabel: 'Organizations',
    roles: ['admin'],
  },
  {
    to: '/admin/plans',
    key: 'plans',
    fallbackLabel: 'Plans & Features',
    roles: ['admin'],
  },
  {
    to: '/admin/payments',
    key: 'paymentsAdmin',
    fallbackLabel: 'Payments',
    roles: ['admin'],
  },
  {
    to: '/consultant',
    key: 'consultantDesk',
    fallbackLabel: 'Consultant Desk',
    roles: ['counsellor'],
  },
  {
    to: '/intake',
    key: 'intake',
    roles: ['nurse', 'shelter_coordinator', 'legal_officer', 'org_user'],
  },
  {
    to: '/report-codes',
    key: 'reportCodes',
    fallbackLabel: 'Report codes',
    roles: ['nurse', 'shelter_coordinator', 'legal_officer', 'counsellor'],
  },
  {
    to: '/consultants',
    key: 'consultants',
    fallbackLabel: 'Volunteer Consultants',
    roles: ['nurse', 'shelter_coordinator', 'legal_officer', 'org_user'],
  },
  {
    to: '/referrals',
    key: 'referrals',
    roles: ['nurse', 'shelter_coordinator', 'legal_officer', 'counsellor', 'org_user'],
  },
  {
    to: '/capacity',
    key: 'capacity',
    roles: ['nurse', 'shelter_coordinator', 'legal_officer', 'counsellor', 'org_user'],
  },
  {
    to: '/gaps',
    key: 'gaps',
    roles: ['responder', 'admin'],
  },
  {
    to: '/alerts',
    key: 'alerts',
    roles: ['responder', 'admin'],
  },
  {
    to: '/audit',
    key: 'audit',
    roles: ['admin'],
  },
  {
    to: '/roadmap',
    key: 'roadmap',
    fallbackLabel: 'USSD Roadmap',
    roles: [
      'admin',
      'nurse',
      'shelter_coordinator',
      'legal_officer',
      'counsellor',
      'responder',
      'org_user',
    ],
  },
  {
    to: '/license',
    key: 'license',
    fallbackLabel: 'Partner Licence',
    roles: [
      'admin',
      'nurse',
      'shelter_coordinator',
      'legal_officer',
      'counsellor',
      'responder',
      'org_user',
    ],
  },
];

export function PortalShell({
  staff,
  onExit,
  onStreamEvent,
  onBackToCalendar,
}: {
  staff: StaffProfile;
  onExit: () => void;
  onStreamEvent?: (evt: StaffStreamEvent) => void;
  onBackToCalendar?: () => void;
}) {
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const roleConfig = ROLE_DESK_CONFIG[staff.role];
  const visibleLinks = ALL_LINKS.filter((item) => item.roles.includes(staff.role));

  useEffect(() => {
    if (staff.id.startsWith('demo-')) return undefined;
    const unsubscribe = portalApi.subscribeStream((evt) => {
      if (evt.event !== 'heartbeat') {
        setLiveNotice(`Live update: ${evt.event} (${new Date(evt.at).toLocaleTimeString()})`);
      }
      onStreamEvent?.(evt);
    });
    return unsubscribe;
  }, [onStreamEvent, staff.id]);

  return (
    <ThemeProvider theme="light">
      <div className="org-portal-shell">
        <div className="org-portal-layout">
          <header className="org-portal-mobilebar">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KokebLogo size={26} />
                <div>
                  <p className="font-semibold text-[#1c261e]">Kokeb (ኮከብ)</p>
                  <p
                    className="text-[11px] font-semibold uppercase tracking-[0.12em]"
                    style={{ color: roleConfig.theme.accentHex }}
                  >
                    {roleConfig.roleLabel} · {staff.serviceId}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[#c8841a] bg-[#f8f1df] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7a4b06]">
                  SYNTHETIC DEMO DATA
                </span>
                {onBackToCalendar ? (
                  <button type="button" className="org-back-pill" onClick={onBackToCalendar}>
                    &larr; Calendar
                  </button>
                ) : null}
                <button type="button" className="org-back-pill" onClick={onExit}>
                  Sign out
                </button>
              </div>
            </div>
            <nav className="flex flex-wrap gap-2" aria-label="Sections">
              {visibleLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `org-nav-pill ${isActive ? 'active' : ''}`}
                >
                  {roleConfig.navLabels[item.key] ?? item.fallbackLabel ?? item.key}
                </NavLink>
              ))}
            </nav>
          </header>

          <aside className="org-portal-sidebar">
            <div className="grid gap-5">
              {onBackToCalendar ? (
                <button type="button" className="org-back-pill w-fit" onClick={onBackToCalendar}>
                  &larr; Back to calendar
                </button>
              ) : null}

              <div className="flex items-center gap-2.5 px-1">
                <KokebLogo size={28} />
                <span className="text-[1.05rem] font-bold tracking-tight text-[#1c261e]">
                  Kokeb (ኮከብ)
                </span>
              </div>

              <div
                className="rounded-[14px] border px-3 py-2.5"
                style={{
                  backgroundColor: roleConfig.theme.tintBgHex,
                  borderColor: roleConfig.theme.tintBorderHex,
                }}
              >
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.12em]"
                  style={{ color: roleConfig.theme.accentHex }}
                >
                  {roleConfig.roleLabel}
                </p>
                <p className="font-semibold text-[#1c261e]">{roleConfig.portalTitle}</p>
                <p className="mt-0.5 text-[11px] uppercase tracking-[0.1em] text-[#6c7268]">
                  {staff.serviceId}
                </p>
              </div>

              <nav className="grid gap-1" aria-label="Sections">
                {visibleLinks.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `org-nav-pill ${isActive ? 'active' : ''}`}
                  >
                    {roleConfig.navLabels[item.key] ?? item.fallbackLabel ?? item.key}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="grid gap-2 border-t border-[#e5e0d4] pt-4">
              <p className="text-xs text-[#6c7268]">
                {staff.email}
                <br />
                {staff.role} · {staff.serviceId}
              </p>
              <button
                type="button"
                className="min-h-tap w-fit text-left text-sm font-semibold text-[#1b4332] underline"
                onClick={onExit}
              >
                Sign out
              </button>
            </div>
          </aside>

          <main className="org-portal-main">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#e5e0d4] bg-white px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[#c8841a] bg-[#f8f1df] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7a4b06]">
                  SYNTHETIC DEMO DATA
                </span>
                <span className="text-[#6c7268]">
                  Partner intake, gap analytics, licensing, and audit logs use synthetic demo
                  fixtures.
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#6c7268]">{roleConfig.roleLabel}</span>
            </div>
            {liveNotice ? (
              <div
                role="status"
                className="mb-4 flex items-center justify-between rounded-[12px] border border-[#e5e0d4] bg-white px-4 py-2.5 text-sm"
              >
                <span>{liveNotice}</span>
                <button type="button" className="underline" onClick={() => setLiveNotice(null)}>
                  Dismiss
                </button>
              </div>
            ) : null}
            <Outlet />
          </main>
        </div>
      </div>
    </ThemeProvider>
  );
}
