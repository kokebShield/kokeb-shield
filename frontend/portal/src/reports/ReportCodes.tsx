import type { StaffIntakeItem, StaffPassportRedeemResponse, StaffProfile } from '@safe-path/shared';
import { Badge, Button, Card, Eyebrow } from '@safe-path/ui';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { decryptPassportPayload, extractOutOfBandKey } from '../lib/decryptPassport.js';
import { redeemDemoPassport } from '../lib/demoPassportStore.js';
import { PortalApiError, portalApi } from '../lib/portalApi.js';

function parseHandoff(value: string): { code: string; key: string } {
  const trimmed = value.trim();
  const hashIndex = trimmed.indexOf('#');
  if (hashIndex < 0) return { code: trimmed.toUpperCase(), key: '' };
  return {
    code: trimmed.slice(0, hashIndex).trim().toUpperCase(),
    key: extractOutOfBandKey(trimmed),
  };
}

export function ReportCodes({ staff, refreshKey }: { staff: StaffProfile; refreshKey: number }) {
  const [handoff, setHandoff] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [notifications, setNotifications] = useState<StaffIntakeItem[]>([]);
  const [redeemed, setRedeemed] = useState<StaffPassportRedeemResponse | null>(null);
  const [report, setReport] = useState<unknown>(null);
  const [error, setError] = useState('');
  const [decryptError, setDecryptError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (staff.id.startsWith('demo-')) {
      setNotifications([]);
      return;
    }
    try {
      const result = await portalApi.listIntake('issued');
      setNotifications(result.items);
    } catch (err) {
      setError(
        err instanceof PortalApiError ? err.message : 'Unable to load report notifications.',
      );
    }
  }, [staff.id, refreshKey]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const decryptReport = async (passport: StaffPassportRedeemResponse, rawKey: string) => {
    setDecryptError('');
    if (!rawKey.trim()) {
      setDecryptError('Paste the full CODE#KEY handoff or the secure key to reveal the report.');
      return;
    }
    try {
      setReport(await decryptPassportPayload(passport.ciphertext, passport.iv, rawKey));
    } catch (err) {
      setReport(null);
      setDecryptError(err instanceof Error ? err.message : 'Unable to decrypt this report.');
    }
  };

  const redeem = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setDecryptError('');
    setReport(null);
    const parsed = parseHandoff(handoff);
    if (parsed.code.length !== 6) {
      setError('Enter the 6-character report code or the complete CODE#KEY handoff.');
      return;
    }
    setLoading(true);
    try {
      const result =
        staff.id.startsWith('demo-')
          ? (redeemDemoPassport(parsed.code) ?? (await portalApi.redeemPassport(parsed.code)))
          : await portalApi.redeemPassport(parsed.code);
      setRedeemed(result);
      const key = parsed.key || keyInput.trim();
      if (parsed.key) setKeyInput(parsed.key);
      await decryptReport(result, key);
      setHandoff('');
      await loadNotifications();
    } catch (err) {
      setError(err instanceof PortalApiError ? err.message : 'Unable to open this report code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-w-0 gap-5">
      <header className="rounded-[18px] border border-[#c5d8bc] bg-[#eef5eb] p-5">
        <Eyebrow>Encrypted report codes</Eyebrow>
        <h1 className="mt-1 font-display text-2xl">Open a survivor report</h1>
        <p className="mt-1.5 text-sm text-[#6c7268]">
          A notification means a report is waiting for your organization. Paste the survivor’s
          secure handoff to view the exact encrypted report.
        </p>
      </header>

      <Card className="grid gap-3 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg text-[#1c261e]">Paste report code</h2>
          <Badge tone={notifications.length > 0 ? 'info' : 'muted'}>
            {`${notifications.length} notification${notifications.length === 1 ? '' : 's'}`}
          </Badge>
        </div>
        <p className="text-sm text-[#6c7268]">
          Use the complete <code>CODE#KEY</code> handoff. The code alone can identify the waiting
          report, but only the survivor’s key can decrypt its contents.
        </p>
        <form className="grid gap-3" onSubmit={(event) => void redeem(event)}>
          <label className="grid gap-1.5">
            <span>Report code or secure handoff</span>
            <input
              className="org-input tracking-[0.08em]"
              maxLength={120}
              placeholder="e.g. 2A3B4C#secure-key"
              value={handoff}
              onChange={(event) => setHandoff(event.target.value)}
            />
          </label>
          <label className="grid gap-1.5">
            <span>Secure key (optional if included above)</span>
            <input
              className="org-input"
              placeholder="Paste the key or QR payload"
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={loading || handoff.trim().length < 6}>
            {loading ? 'Opening encrypted report…' : 'Open exact report'}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="text-[#c0392b]">
            {error}
          </p>
        ) : null}
        {decryptError ? (
          <p role="alert" className="text-[#c0392b]">
            {decryptError}
          </p>
        ) : null}
      </Card>

      {redeemed && (
        <Card className="grid gap-3 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">Report opened</Badge>
            <span className="text-sm text-[#6c7268]">
              Expires {new Date(redeemed.expiresAt).toLocaleString()}
            </span>
          </div>
          {report ? (
            <pre className="whitespace-pre-wrap overflow-auto rounded-[10px] border border-[#e5e0d4] bg-[#f7f5ee] p-4 text-sm">
              {typeof report === 'string' ? report : JSON.stringify(report, null, 2)}
            </pre>
          ) : (
            <p className="text-sm text-[#6c7268]">
              The report is still encrypted. Paste the secure key above to reveal it.
            </p>
          )}
        </Card>
      )}

      <Card className="grid gap-2 bg-white p-5">
        <h2 className="font-display text-lg text-[#1c261e]">Incoming notifications</h2>
        {notifications.length === 0 ? (
          <p className="text-sm text-[#6c7268]">
            No new encrypted reports are waiting for {staff.serviceId}.
          </p>
        ) : (
          notifications.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e0d4] py-2 last:border-b-0"
            >
              <div>
                <strong>Encrypted report waiting</strong>
                <p className="text-xs text-[#6c7268]">
                  Received {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
              <Badge tone="warning">Code required</Badge>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
