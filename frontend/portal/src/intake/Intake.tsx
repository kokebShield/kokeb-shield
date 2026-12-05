import type {
  PassportMessageSender,
  Service,
  StaffIntakeItem,
  StaffPassportRedeemResponse,
  StaffProfile,
} from '@safe-path/shared';
import { Badge, Button, Card, Eyebrow } from '@safe-path/ui';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  decryptPassportPayload,
  encryptReplyWithOutOfBandKey,
  extractOutOfBandKey,
} from '../lib/decryptPassport.js';
import { toServiceFallbackList } from '../lib/demoAccounts.js';
import { PortalApiError, portalApi } from '../lib/portalApi.js';
import { ROLE_DESK_CONFIG } from '../roleConfig.js';
import { redeemDemoPassport } from '../lib/demoPassportStore.js';

interface DecryptedMessage {
  id: string;
  sender: PassportMessageSender;
  text: string;
  createdAt: string;
}

interface StructuredTriageReport {
  summary?: string;
  timingWindow?: string;
  scopes?: string[];
  createdAt?: string;
}

function parseCodeAndOptionalKey(rawInput: string): { code: string; optionalKey: string | null } {
  const trimmed = rawInput.trim();
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    const codePart = trimmed.slice(0, hashIdx).trim().toUpperCase();
    const keyPart = extractOutOfBandKey(trimmed);
    return { code: codePart, optionalKey: keyPart };
  }
  return { code: trimmed.toUpperCase(), optionalKey: null };
}

export function Intake({ staff, refreshKey }: { staff: StaffProfile; refreshKey: number }) {
  const [codeInput, setCodeInput] = useState('');
  const [queue, setQueue] = useState<StaffIntakeItem[]>([]);
  const [serviceInfo, setServiceInfo] = useState<Service | null>(null);
  const [redeemed, setRedeemed] = useState<StaffPassportRedeemResponse | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [decryptedReport, setDecryptedReport] = useState<StructuredTriageReport | string | null>(
    null,
  );
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [error, setError] = useState('');
  const [decryptError, setDecryptError] = useState('');
  const [loading, setLoading] = useState(true);

  const roleConfig = ROLE_DESK_CONFIG[staff.role];

  const loadQueue = useCallback(async () => {
    if (staff.id.startsWith('demo-')) {
      const localSvc =
        toServiceFallbackList().find((s) => s.id === staff.serviceId) ??
        toServiceFallbackList()[0] ??
        null;
      setServiceInfo(localSvc);
      setQueue([]);
      setLoading(false);
      return;
    }
    try {
      const [intakeRes, svcRes] = await Promise.all([
        portalApi.listIntake(),
        portalApi.getServiceById(staff.serviceId).catch(() => null),
      ]);
      setQueue(intakeRes.items);
      if (svcRes?.service) {
        setServiceInfo(svcRes.service);
      }
    } catch (err) {
      setError(err instanceof PortalApiError ? err.message : 'Unable to load intake queue');
    } finally {
      setLoading(false);
    }
  }, [staff.id, staff.serviceId]);

  const loadAndDecryptMessages = useCallback(async (passportId: string, keyRaw: string) => {
    try {
      const res = await portalApi.listPassportMessages(passportId);
      const out: DecryptedMessage[] = [];
      for (const item of res.items) {
        if (!keyRaw.trim()) {
          out.push({
            id: item.id,
            sender: item.sender,
            text: '[Paste survivor key to decrypt]',
            createdAt: item.createdAt,
          });
          continue;
        }
        try {
          const plain = await decryptPassportPayload(item.ciphertext, item.iv, keyRaw);
          const obj =
            plain && typeof plain === 'object' ? (plain as { text?: unknown }) : undefined;
          const text =
            typeof obj?.text === 'string'
              ? obj.text
              : typeof plain === 'string'
                ? plain
                : JSON.stringify(plain);
          out.push({ id: item.id, sender: item.sender, text, createdAt: item.createdAt });
        } catch {
          out.push({
            id: item.id,
            sender: item.sender,
            text: '[Encrypted with a different key]',
            createdAt: item.createdAt,
          });
        }
      }
      setMessages(out);
    } catch {
      // Ignore transient load failures on refresh.
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    if (redeemed) {
      void loadAndDecryptMessages(redeemed.id, keyInput);
    }
  }, [loadQueue, loadAndDecryptMessages, redeemed, keyInput, refreshKey]);

  const decryptReportAndMessages = useCallback(
    async (passport: StaffPassportRedeemResponse, rawKey: string) => {
      setDecryptError('');
      try {
        const data = await decryptPassportPayload(passport.ciphertext, passport.iv, rawKey);
        if (data && typeof data === 'object') {
          setDecryptedReport(data as StructuredTriageReport);
        } else {
          setDecryptedReport(String(data));
        }
        await loadAndDecryptMessages(passport.id, rawKey);
      } catch (err) {
        setDecryptError(err instanceof Error ? err.message : 'Decryption failed');
      }
    },
    [loadAndDecryptMessages],
  );

  async function handleRedeem(event: FormEvent) {
    event.preventDefault();
    setError('');
    setDecryptError('');
    setDecryptedReport(null);
    setMessages([]);

    const { code, optionalKey } = parseCodeAndOptionalKey(codeInput);
    if (code.length !== 6) {
      setError('Enter a 6-character code (or CODE#KEY handoff string).');
      return;
    }

    try {
      const result =
        staff.id.startsWith('demo-')
          ? (redeemDemoPassport(code) ?? (await portalApi.redeemPassport(code)))
          : await portalApi.redeemPassport(code);
      setRedeemed(result);
      setCodeInput('');
      if (optionalKey) {
        setKeyInput(optionalKey);
        await decryptReportAndMessages(result, optionalKey);
      } else {
        await loadAndDecryptMessages(result.id, keyInput);
      }
      await loadQueue();
    } catch (err) {
      setError(err instanceof PortalApiError ? err.message : 'Unable to redeem passport');
    }
  }

  async function handleSendReply(event: FormEvent) {
    event.preventDefault();
    if (!redeemed || !keyInput.trim() || !replyText.trim()) return;
    setDecryptError('');
    setSendingReply(true);
    try {
      const encrypted = await encryptReplyWithOutOfBandKey(
        { text: replyText.trim(), sentAt: new Date().toISOString() },
        keyInput,
      );
      await portalApi.sendPassportMessage(redeemed.id, encrypted.ciphertext, encrypted.iv);
      setReplyText('');
      await loadAndDecryptMessages(redeemed.id, keyInput);
    } catch (err) {
      setDecryptError(
        err instanceof PortalApiError || err instanceof Error
          ? err.message
          : 'Failed to encrypt/send reply',
      );
    } finally {
      setSendingReply(false);
    }
  }

  async function updateStatus(id: string, status: 'accepted' | 'closed') {
    setError('');
    try {
      await portalApi.updatePassportStatus(id, status);
      await loadQueue();
    } catch (err) {
      setError(err instanceof PortalApiError ? err.message : 'Status update failed');
    }
  }

  const orgDisplayName = serviceInfo?.names.en ?? staff.serviceId;
  const activeCount = queue.filter((row) => row.status !== 'closed').length;
  const priorityCount = queue.filter((row) =>
    row.scopes.some((s) => roleConfig.intake.highlightScopes.includes(s)),
  ).length;

  return (
    <div className="grid min-w-0 gap-5">
      <header
        className="rounded-[18px] border p-5"
        style={{
          backgroundColor: roleConfig.theme.tintBgHex,
          borderColor: roleConfig.theme.tintBorderHex,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>{roleConfig.intake.eyebrow}</Eyebrow>
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: roleConfig.theme.tintBorderHex,
              color: roleConfig.theme.accentHex,
            }}
          >
            {orgDisplayName} · {roleConfig.roleLabel}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl">{roleConfig.intake.heading}</h1>
        <p className="mt-1.5 text-sm text-[#6c7268]">{roleConfig.intake.subtitle}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Active requests
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">{activeCount}</p>
        </div>
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Priority cases
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">{priorityCount}</p>
        </div>
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Desk status
          </p>
          <p className="mt-2">
            <Badge tone={serviceInfo?.capacity_status === 'available' ? 'info' : 'warning'}>
              {serviceInfo
                ? roleConfig.capacity.options[serviceInfo.capacity_status].label
                : 'Open'}
            </Badge>
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="org-portal-card bg-white p-5">
          <h2 className="mb-3 font-display text-lg text-[#1c261e]">Open a survivor report</h2>
          <form className="grid min-w-0 gap-3" onSubmit={(e) => void handleRedeem(e)}>
            <label className="grid min-w-0 gap-1.5">
              <span>Passport code or handoff string</span>
              <input
                className="org-input tracking-[0.08em]"
                maxLength={120}
                required
                placeholder="e.g. 2A3B4C or 2A3B4C#key"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={codeInput.trim().length < 6}>
              {roleConfig.intake.redeemButton}
            </Button>
          </form>
        </Card>

        <Card className="org-portal-card grid gap-2.5 bg-white p-5">
          <strong style={{ color: roleConfig.theme.accentHex }}>
            {roleConfig.intake.protocolTitle}
          </strong>
          <ul className="grid gap-1.5 text-sm text-[#6c7268]">
            {roleConfig.intake.checklist.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
          <div className="pt-1">
            <Link to="/referrals" className="text-sm font-semibold text-[#1b4332] underline">
              {roleConfig.navLabels.referrals} &rarr;
            </Link>
          </div>
        </Card>
      </div>

      {error ? (
        <p role="alert" className="text-[#c0392b]">
          {error}
        </p>
      ) : null}

      {redeemed ? (
        <Card className="grid gap-4 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">{`Redeemed: ${redeemed.id}`}</Badge>
            {redeemed.scopes.map((scope) => (
              <Badge
                key={scope}
                tone={roleConfig.intake.highlightScopes.includes(scope) ? 'info' : 'warning'}
              >
                {scope}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              className="min-h-tap flex-1 border border-border px-3"
              placeholder="Paste QR JSON, URL #k=..., or raw key"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
            <Button type="button" onClick={() => void decryptReportAndMessages(redeemed, keyInput)}>
              Decrypt in browser
            </Button>
          </div>
          {decryptError ? (
            <p role="alert" className="text-[#c0392b]">
              {decryptError}
            </p>
          ) : null}

          {decryptedReport ? (
            typeof decryptedReport === 'string' ? (
              <pre className="overflow-auto border border-border bg-surface p-3 text-sm">
                {decryptedReport}
              </pre>
            ) : (
              <div className="grid gap-2 border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>Decrypted {roleConfig.intake.eyebrow} Report</strong>
                  {decryptedReport.timingWindow === 'within72' && (
                    <Badge tone="danger">URGENT: Within 72h medical window</Badge>
                  )}
                  {decryptedReport.timingWindow === 'past72' && <Badge tone="info">Past 72h</Badge>}
                </div>
                {decryptedReport.scopes && (
                  <p className="text-xs text-muted">
                    Consented scopes: {decryptedReport.scopes.join(', ')}
                  </p>
                )}
                <pre className="whitespace-pre-wrap text-sm">
                  {decryptedReport.summary ?? JSON.stringify(decryptedReport, null, 2)}
                </pre>
              </div>
            )
          ) : null}

          <div className="grid gap-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <strong>Encrypted two-way messages ({messages.length})</strong>
              <button
                type="button"
                className="border border-border px-2 py-1 text-xs"
                onClick={() => void loadAndDecryptMessages(redeemed.id, keyInput)}
              >
                Refresh messages
              </button>
            </div>
            {roleConfig.intake.quickReplies.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {roleConfig.intake.quickReplies.map((template) => (
                  <button
                    key={template}
                    type="button"
                    disabled={!keyInput.trim()}
                    className="border border-border bg-surface px-2.5 py-1 text-left text-xs disabled:opacity-50"
                    onClick={() => setReplyText(template)}
                  >
                    + Quick reply: {template.slice(0, 56)}…
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-2">
              {messages.length === 0 ? (
                <p className="text-sm text-muted">No follow-up messages yet.</p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`border border-border p-2 text-sm ${
                      m.sender === 'organization' ? 'bg-[#eef6ea]' : 'bg-surface'
                    }`}
                  >
                    <strong>{m.sender === 'survivor' ? 'Survivor' : orgDisplayName}:</strong>{' '}
                    {m.text}
                    <div className="text-xs text-muted">
                      {new Date(m.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
            <form className="flex flex-wrap gap-2" onSubmit={(e) => void handleSendReply(e)}>
              <input
                type="text"
                className="min-h-tap flex-1 border border-border px-3"
                placeholder="Write encrypted reply to survivor…"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                disabled={!keyInput.trim()}
              />
              <Button
                type="submit"
                disabled={sendingReply || !keyInput.trim() || !replyText.trim()}
              >
                {sendingReply ? 'Sending…' : 'Send encrypted reply'}
              </Button>
            </form>
          </div>
        </Card>
      ) : null}

      {loading ? (
        <p className="text-sm text-[#6c7268]">
          Loading {roleConfig.intake.eyebrow.toLowerCase()} queue…
        </p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Passport ID</th>
                <th>Arrived</th>
                <th>Status</th>
                <th>Shared Areas</th>
                <th>Routing</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6}>{roleConfig.intake.emptyQueue}</td>
                </tr>
              ) : (
                queue.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Passport ID" className="font-mono text-xs">
                      {row.id}
                    </td>
                    <td data-label="Arrived">{new Date(row.createdAt).toLocaleString()}</td>
                    <td data-label="Status">
                      <Badge tone="info">{row.status}</Badge>
                    </td>
                    <td data-label="Shared Areas">{row.scopes.join(', ')}</td>
                    <td data-label="Routing">{row.routing}</td>
                    <td data-label="Actions" className="flex flex-wrap gap-2">
                      {(row.status === 'redeemed' || row.status === 'referred') && (
                        <button
                          type="button"
                          className="org-btn-secondary"
                          onClick={() => void updateStatus(row.id, 'accepted')}
                        >
                          Accept
                        </button>
                      )}
                      {(row.status === 'redeemed' ||
                        row.status === 'accepted' ||
                        row.status === 'referred') && (
                        <button
                          type="button"
                          className="org-btn-secondary"
                          onClick={() => void updateStatus(row.id, 'closed')}
                        >
                          Close
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
