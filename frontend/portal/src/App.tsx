import type { StaffProfile, StaffStreamEvent } from '@safe-path/shared';
import { useEffect, useState } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminDesk } from './admin/AdminDesk.js';
import { OrganizationsDesk } from './admin/OrganizationsDesk.js';
import { PaymentsDesk } from './admin/PaymentsDesk.js';
import { PlansDesk } from './admin/PlansDesk.js';
import { Alerts } from './alerts/Alerts.js';
import { Audit } from './audit/Audit.js';
import { Login } from './auth/Login.js';
import { Capacity } from './capacity/Capacity.js';
import { ConsultantDesk } from './consultant/ConsultantDesk.js';
import { ManageConsultants } from './consultant/ManageConsultants.js';
import { Gaps } from './gaps/Gaps.js';
import { Intake } from './intake/Intake.js';
import { PartnerLicense } from './license/PartnerLicense.js';
import { PortalShell } from './layout/PortalShell.js';
import { licensingApi } from './lib/licensingApi.js';
import { portalApi } from './lib/portalApi.js';
import './portal-cycle.css';
import { Referrals } from './referrals/Referrals.js';
import { ReportCodes } from './reports/ReportCodes.js';
import { UssdRoadmapCard } from './roadmap/UssdRoadmapCard.js';
import { ROLE_DESK_CONFIG } from './roleConfig.js';

export function PortalApp({
  skipSessionCheck = false,
  embedded = false,
  onBackToCalendar,
}: {
  skipSessionCheck?: boolean;
  embedded?: boolean;
  onBackToCalendar?: () => void;
}) {
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(!skipSessionCheck);
  const [streamTick, setStreamTick] = useState(0);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);

  useEffect(() => {
    if (skipSessionCheck) {
      return;
    }
    let mounted = true;
    portalApi
      .getMe()
      .then((res) => {
        if (mounted) {
          setStaff(res.staff);
        }
      })
      .catch(() => {
        if (mounted) {
          setStaff(null);
        }
      })
      .finally(() => {
        if (mounted) {
          setCheckingSession(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [skipSessionCheck]);

  const handleSignOut = async () => {
    try {
      await portalApi.logout();
    } catch {
      // Ignore logout transport errors locally.
    }
    setStaff(null);
  };

  const handleStreamEvent = (_evt: StaffStreamEvent) => {
    setStreamTick((prev) => prev + 1);
  };

  if (checkingSession) {
    return (
      <main className="org-portal-shell grid place-items-center">
        <p>Checking staff session…</p>
      </main>
    );
  }

  if (staff && staff.mfaVerified && staff.mustChangePassword) {
    return (
      <main className="org-portal-shell grid place-items-center p-6">
        <section className="org-portal-card max-w-md w-full bg-white p-6 space-y-4">
          <h1 className="text-xl font-bold">Change Temporary Password</h1>
          <p className="text-sm opacity-80">
            For security, please replace your temporary password before accessing the Partner
            Portal.
          </p>
          {pwdError && (
            <p className="text-sm text-[#8c3b32]" role="alert">
              {pwdError}
            </p>
          )}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setPwdError(null);
              void licensingApi
                .changePassword(curPwd, newPwd)
                .then(() => {
                  setCurPwd('');
                  setNewPwd('');
                  setStaff({ ...staff, mustChangePassword: false });
                })
                .catch((err: unknown) => {
                  setPwdError(err instanceof Error ? err.message : 'Password change failed');
                });
            }}
          >
            <input
              className="org-input w-full"
              type="password"
              placeholder="Temporary password"
              required
              minLength={8}
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
            />
            <input
              className="org-input w-full"
              type="password"
              placeholder="New password (min 8 chars)"
              required
              minLength={8}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
            />
            <button type="submit" className="sp-call-pill w-full">
              Update Password &amp; Continue
            </button>
          </form>
        </section>
      </main>
    );
  }

  const defaultRoute = staff ? ROLE_DESK_CONFIG[staff.role].defaultRoute : '/intake';
  const routesTree =
    staff && staff.mfaVerified ? (
      <Routes>
        <Route
          element={
            <PortalShell
              staff={staff}
              onExit={() => void handleSignOut()}
              onStreamEvent={handleStreamEvent}
              {...(onBackToCalendar ? { onBackToCalendar } : {})}
            />
          }
        >
          <Route
            path="/intake"
            element={
              staff.role === 'admin' ? (
                <Navigate to="/admin" replace />
              ) : staff.role === 'counsellor' ? (
                <Navigate to="/consultant" replace />
              ) : (
                <Intake staff={staff} refreshKey={streamTick} />
              )
            }
          />
          <Route path="/consultant" element={<ConsultantDesk staff={staff} />} />
          <Route path="/consultants" element={<ManageConsultants staff={staff} />} />
          <Route
            path="/report-codes"
            element={<ReportCodes staff={staff} refreshKey={streamTick} />}
          />
          <Route path="/referrals" element={<Referrals staff={staff} refreshKey={streamTick} />} />
          <Route path="/capacity" element={<Capacity staff={staff} />} />
          <Route path="/gaps" element={<Gaps staff={staff} />} />
          <Route path="/alerts" element={<Alerts staff={staff} refreshKey={streamTick} />} />
          <Route path="/audit" element={<Audit staff={staff} />} />
          <Route path="/admin" element={<AdminDesk />} />
          <Route path="/admin/organizations" element={<OrganizationsDesk />} />
          <Route path="/admin/plans" element={<PlansDesk />} />
          <Route path="/admin/payments" element={<PaymentsDesk />} />
          <Route path="/roadmap" element={<UssdRoadmapCard />} />
          <Route path="/license" element={<PartnerLicense staff={staff} />} />
          <Route path="*" element={<Navigate to={defaultRoute} replace />} />
        </Route>
      </Routes>
    ) : (
      <Login
        initialStaff={staff}
        onAuthenticated={(verified) => setStaff(verified)}
        {...(onBackToCalendar ? { onBackToCalendar } : {})}
      />
    );

  return embedded ? (
    <MemoryRouter
      key={staff ? `${staff.id}-${staff.role}-${staff.mfaVerified ? '1' : '0'}` : 'anon'}
      initialEntries={[defaultRoute]}
    >
      {routesTree}
    </MemoryRouter>
  ) : (
    <BrowserRouter>{routesTree}</BrowserRouter>
  );
}
