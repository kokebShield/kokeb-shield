import type { StaffProfile } from '@safe-path/shared';
import { Button, SyntheticBadge } from '@safe-path/ui';
import { type FormEvent, useState } from 'react';
import { KokebLogo, PasswordEyeIcon } from '../components/KokebLogo.js';
import { authenticateDemoAccount } from '../lib/demoAccounts.js';
import { PortalApiError, portalApi } from '../lib/portalApi.js';

export function Login({
  initialStaff,
  onAuthenticated,
  onBackToCalendar,
}: {
  initialStaff?: StaffProfile | null;
  onAuthenticated: (staff: StaffProfile) => void;
  onBackToCalendar?: () => void;
}) {
  const [step, setStep] = useState<'credentials' | 'mfa'>(
    initialStaff && !initialStaff.mfaVerified ? 'mfa' : 'credentials',
  );
  const [pendingStaff, setPendingStaff] = useState<StaffProfile | null>(initialStaff ?? null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submitCredentials(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      // Built-in & locally created demo accounts (Admin / Organization / Volunteer Consultant)
      const demoStaff = authenticateDemoAccount(email, password);
      if (demoStaff) {
        onAuthenticated(demoStaff);
        return;
      }

      const res = await portalApi.login(email.trim(), password.trim());
      setPendingStaff(res.staff);
      if (res.mfaRequired && !res.staff.mfaVerified) {
        setStep('mfa');
      } else {
        onAuthenticated(res.staff);
      }
    } catch (err) {
      if (err instanceof PortalApiError) {
        setError(
          err.status === 423
            ? 'Account temporarily locked after failed login attempts. Try again shortly.'
            : err.message,
        );
      } else {
        setError('Invalid credentials or unable to reach the backend API.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function submitMfa(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await portalApi.verifyMfa(totpCode.trim());
      onAuthenticated(res.staff);
    } catch (err) {
      if (err instanceof PortalApiError) {
        setError(
          err.status === 423
            ? 'Account temporarily locked after failed verification attempts.'
            : err.message,
        );
      } else {
        setError('Unable to verify authenticator code.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="org-portal-shell px-4 py-6 sm:px-6">
      {onBackToCalendar ? (
        <div className="mx-auto mb-4 max-w-5xl">
          <button type="button" className="org-back-pill" onClick={onBackToCalendar}>
            &larr; Back to calendar
          </button>
        </div>
      ) : null}

      <div className="mx-auto grid max-w-6xl gap-8 py-4 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="grid min-w-0 gap-3 pt-2">
          <div className="flex items-center gap-2.5">
            <KokebLogo size={34} />
            <span className="text-lg font-bold tracking-tight text-[#1c261e]">
              Kokeb (ኮከብ) · Partner Portal
            </span>
          </div>
          <SyntheticBadge />
          <h1 className="font-display text-3xl text-[#1c261e]">Institution &amp; Partner Login</h1>
          <p className="max-w-lg text-sm leading-relaxed text-[#6c7268]">
            Dedicated workspaces for Platform Admins, Ethiopian One-Stop Organizations, and
            Volunteer Consultants. Sign in below to open your dashboard.
          </p>
        </div>

        <section className="org-portal-card bg-white p-6 sm:p-7">
          {step === 'credentials' ? (
            <form className="grid min-w-0 gap-4" onSubmit={(e) => void submitCredentials(e)}>
              <h2 className="font-display text-xl text-[#1c261e]">Sign in</h2>
              <label className="grid min-w-0 gap-1.5">
                <span>Staff email</span>
                <input
                  type="email"
                  required
                  className="org-input"
                  placeholder="admin@kokeb.demo"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                />
              </label>
              <label className="grid min-w-0 gap-1.5">
                <span>Password</span>
                <div className="org-pass-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    className="org-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="org-pass-eye"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    <PasswordEyeIcon visible={showPassword} />
                  </button>
                </div>
              </label>
              {error ? (
                <p role="alert" className="text-sm text-[#9e3b33]">
                  {error}
                </p>
              ) : null}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          ) : (
            <form className="grid min-w-0 gap-4" onSubmit={(e) => void submitMfa(e)}>
              <p className="text-sm text-[#6c7268]">
                Signed in as <strong>{pendingStaff?.email}</strong> ({pendingStaff?.role}). Enter
                the 6-digit authenticator code.
              </p>
              <label className="grid min-w-0 gap-1.5">
                <span>6-digit TOTP verification code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  placeholder="123456"
                  className="org-input tracking-[0.25em]"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  autoComplete="one-time-code"
                />
              </label>
              {error ? (
                <p role="alert" className="text-sm text-[#9e3b33]">
                  {error}
                </p>
              ) : null}
              <Button type="submit" disabled={submitting || totpCode.length !== 6}>
                {submitting ? 'Verifying…' : 'Verify & enter desk'}
              </Button>
              <button
                type="button"
                className="min-h-tap text-left text-sm text-[#1b4332] underline"
                onClick={() => {
                  setStep('credentials');
                  setTotpCode('');
                  setError('');
                }}
              >
                Use a different account
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
