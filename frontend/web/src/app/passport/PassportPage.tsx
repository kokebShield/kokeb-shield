import {
  PUBLIC_ROUTE_FIXTURES,
  type ConsentScope,
  type PassportCreateResponse,
  type PassportMessageSender,
  type PassportStatusResponse,
  type Service,
} from '@safe-path/shared';
import { useCallback, useEffect, useState } from 'react';
import { ApiClientError, createApiClient } from '../../lib/api.js';
import type { SavedReferralRecord } from '../../lib/crypto/survivorHistoryStore.js';
import {
  decryptWithOutOfBandKey,
  encryptPassportForHandoff,
  encryptWithOutOfBandKey,
  extractOutOfBandKey,
} from '../../lib/crypto/passportCrypto.js';
import { createPassportKeyQrPayload } from '../../lib/qr.js';
import { saveDemoPassport } from '../../lib/demoPassportStore.js';

const ALL_SCOPES: ConsentScope[] = [
  'triage_summary',
  'referral_routing',
  'care_notes',
  'follow_up_preferences',
];

interface DecryptedMessage {
  id: string;
  sender: PassportMessageSender;
  text: string;
  createdAt: string;
}

export function PassportPage({
  initialSummary = '',
  initialServiceId = '',
  initialTimingStatus = null,
  savedReferrals = [],
  onSaveReferral,
}: {
  initialSummary?: string;
  initialServiceId?: string;
  initialTimingStatus?: 'within72' | 'past72' | null;
  savedReferrals?: SavedReferralRecord[];
  onSaveReferral?: (record: SavedReferralRecord) => void;
}) {
  const hasChatReport = initialSummary.trim().length > 0;
  const [services, setServices] = useState<Service[]>(PUBLIC_ROUTE_FIXTURES.services.items);
  const [usedFallbackServices, setUsedFallbackServices] = useState(false);
  const [selectedService, setSelectedService] = useState(
    initialServiceId || PUBLIC_ROUTE_FIXTURES.services.items[0]?.id || 'gandhi-osc',
  );
  const [scopes, setScopes] = useState<ConsentScope[]>(['triage_summary', 'referral_routing']);
  const [summaryText, setSummaryText] = useState(initialSummary);
  const [codeWord, setCodeWord] = useState('');
  const [consent, setConsent] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [copiedHandoff, setCopiedHandoff] = useState(false);

  const [created, setCreated] = useState<{
    api: PassportCreateResponse;
    outOfBandKey: string;
    serviceId: string;
    scopes: ConsentScope[];
    offlineFallback: boolean;
  } | null>(null);

  const [lookupCode, setLookupCode] = useState('');
  const [lookupSecret, setLookupSecret] = useState('');
  const [lookupKey, setLookupKey] = useState('');
  const [statusResult, setStatusResult] = useState<PassportStatusResponse | null>(null);
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [revokeMessage, setRevokeMessage] = useState('');

  useEffect(() => {
    if (initialSummary) setSummaryText(initialSummary);
  }, [initialSummary]);

  useEffect(() => {
    if (initialServiceId) setSelectedService(initialServiceId);
  }, [initialServiceId]);

  useEffect(() => {
    let mounted = true;
    const client = createApiClient({
      onFallback: () => {
        if (mounted) setUsedFallbackServices(true);
      },
    });
    client.listServices({ limit: 50 }).then((res) => {
      if (!mounted || res.items.length === 0) return;
      const prioritized = [...res.items].sort((a, b) => {
        const aSynthetic = a.id.startsWith('svc-synth-') ? 1 : 0;
        const bSynthetic = b.id.startsWith('svc-synth-') ? 1 : 0;
        return aSynthetic - bSynthetic;
      });
      setServices(prioritized);
      setSelectedService((prev) =>
        prioritized.some((s) => s.id === prev) ? prev : (prioritized[0]?.id ?? prev),
      );
    });
    return () => {
      mounted = false;
    };
  }, []);

  const toggleScope = (scope: ConsentScope) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const syncThread = useCallback(async (code: string, secret: string, keyInput: string) => {
    setStatusError('');
    const trimmedCode = code.trim().toUpperCase();
    const trimmedSecret = secret.trim();
    if (trimmedCode.length !== 6 || !trimmedSecret) {
      setStatusError('Enter your 6-character code and revoke token or code word.');
      return;
    }

    try {
      const client = createApiClient();
      const authPayload =
        trimmedSecret.length >= 32
          ? { code: trimmedCode, revokeToken: trimmedSecret }
          : { code: trimmedCode, codeWord: trimmedSecret };

      const [statusRes, msgRes] = await Promise.all([
        client.checkPassportStatus(authPayload),
        client.listPassportMessages(authPayload),
      ]);
      setStatusResult(statusRes);

      if (keyInput.trim()) {
        const decryptedList: DecryptedMessage[] = [];
        for (const item of msgRes.items) {
          try {
            const plain = await decryptWithOutOfBandKey(item.ciphertext, item.iv, keyInput);
            const obj =
              plain && typeof plain === 'object' ? (plain as { text?: unknown }) : undefined;
            const text =
              typeof obj?.text === 'string'
                ? obj.text
                : typeof plain === 'string'
                  ? plain
                  : JSON.stringify(plain);
            decryptedList.push({
              id: item.id,
              sender: item.sender,
              text,
              createdAt: item.createdAt,
            });
          } catch {
            decryptedList.push({
              id: item.id,
              sender: item.sender,
              text: '[Encrypted with a different key]',
              createdAt: item.createdAt,
            });
          }
        }
        setMessages(decryptedList);
      } else {
        setMessages([]);
      }
    } catch (err) {
      setStatusError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sync status or messages (check credentials or connection).',
      );
    }
  }, []);

  const handleCreatePassport = async () => {
    setCreateError('');
    setRevokeMessage('');
    if (!hasChatReport) {
      setCreateError('Complete a help chat and prepare the report before generating a code.');
      return;
    }
    if (scopes.length === 0) {
      setCreateError('Select at least one consent scope.');
      return;
    }
    if (!consent) {
      setCreateError('Explicit consent is required.');
      return;
    }

    setCreating(true);
    let fellBack = false;
    try {
      const encrypted = await encryptPassportForHandoff({
        createdAt: new Date().toISOString(),
        timingWindow: initialTimingStatus ?? 'unknown',
        scopes,
        summary: summaryText.trim() || 'Survivor-selected intake summary',
      });

      const client = createApiClient({
        onFallback: () => {
          fellBack = true;
        },
      });

      const trimmedCodeWord = codeWord.trim();
      const apiRes = await client.createPassport({
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        scopes,
        routing: selectedService,
        consent: true,
        ...(trimmedCodeWord.length >= 3 ? { codeWord: trimmedCodeWord } : {}),
      });

      const effectiveApiRes = fellBack
        ? { ...apiRes, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }
        : apiRes;
      if (fellBack) {
        saveDemoPassport({
          api: effectiveApiRes,
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          scopes: [...scopes],
          routing: selectedService,
          createdAt: new Date().toISOString(),
        });
      }

      const createdPayload = {
        api: effectiveApiRes,
        outOfBandKey: encrypted.outOfBandKey,
        serviceId: selectedService,
        scopes: [...scopes],
        offlineFallback: fellBack,
      };
      setCreated(createdPayload);
      onSaveReferral?.({
        id: effectiveApiRes.id,
        code: effectiveApiRes.code,
        revokeToken: effectiveApiRes.revokeToken,
        outOfBandKey: encrypted.outOfBandKey,
        serviceId: selectedService,
        scopes: [...scopes],
        summary: summaryText.trim() || 'Survivor-selected intake summary',
        status: 'issued',
        expiresAt: effectiveApiRes.expiresAt,
        createdAt: new Date().toISOString(),
        offlineFallback: fellBack,
      });
      setLookupCode(effectiveApiRes.code);
      setLookupSecret(effectiveApiRes.revokeToken);
      setLookupKey(encrypted.outOfBandKey);
      setMessages([]);
      setStatusResult({
        status: 'issued',
        expiresAt: effectiveApiRes.expiresAt,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setCreateError(
        err instanceof ApiClientError ? err.message : 'Unable to create encrypted passport.',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSendFollowUp = async () => {
    setStatusError('');
    const trimmedText = replyText.trim();
    const trimmedSecret = lookupSecret.trim();
    const trimmedCode = lookupCode.trim().toUpperCase();
    if (!trimmedText || trimmedCode.length !== 6 || !trimmedSecret || !lookupKey.trim()) {
      setStatusError('Code, secret, encryption key, and message text are required.');
      return;
    }

    setSendingMsg(true);
    try {
      const encrypted = await encryptWithOutOfBandKey(
        { text: trimmedText, sentAt: new Date().toISOString() },
        lookupKey,
      );
      const client = createApiClient();
      const auth =
        trimmedSecret.length >= 32
          ? { code: trimmedCode, revokeToken: trimmedSecret }
          : { code: trimmedCode, codeWord: trimmedSecret };
      await client.sendPassportMessage({
        ...auth,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
      });
      setReplyText('');
      await syncThread(trimmedCode, trimmedSecret, lookupKey);
    } catch (err) {
      setStatusError(
        err instanceof ApiClientError ? err.message : 'Unable to send encrypted message.',
      );
    } finally {
      setSendingMsg(false);
    }
  };

  const handleRevoke = async () => {
    if (!created) return;
    setStatusError('');
    setRevokeMessage('');
    try {
      const client = createApiClient();
      const res = await client.revokePassport(created.api.id, {
        revokeToken: created.api.revokeToken,
      });
      setRevokeMessage(`Passport ${res.status} at ${new Date(res.revokedAt).toLocaleString()}.`);
      setMessages([]);
      setStatusResult(null);
    } catch (err) {
      setStatusError(err instanceof ApiClientError ? err.message : 'Unable to revoke passport.');
    }
  };

  const copyHandoffString = async () => {
    if (!created) return;
    const handoff = `${created.api.code}#${created.outOfBandKey}`;
    try {
      await navigator.clipboard.writeText(handoff);
      setCopiedHandoff(true);
      setTimeout(() => setCopiedHandoff(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <section aria-label="Tell-once referral passport">
      <div className="banner-row">
        <span className="badge warn">SYNTHETIC DEMO DATA</span>
        <span className="badge warn">
          {usedFallbackServices ? 'OFFLINE FALLBACK FIXTURES' : 'CONNECTED TO ORGANIZATION API'}
        </span>
        <span className="badge">AES-GCM-256 on device · 24h expiry · Encrypted two-way thread</span>
      </div>
      <h1>Tell-once referral passport</h1>
      <p className="notice">
        {hasChatReport
          ? 'Your prepared chat report will be encrypted on this device before it is sent to the selected organization.'
          : 'A report code is available only after you complete a help chat and prepare a report.'}
      </p>

      <div className="grid-2">
        <article className="panel">
          <label htmlFor="passport-svc">Destination organization</label>
          <select
            id="passport-svc"
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.names.en} ({s.capacity_status})
              </option>
            ))}
          </select>

          <details className="passport-advanced">
            <summary>Choose what to share</summary>
          <p>
            <strong>Consent scopes:</strong>
          </p>
          <div className="banner-row">
            {ALL_SCOPES.map((scope) => (
              <button
                key={scope}
                type="button"
                className={scopes.includes(scope) ? 'step done' : 'step'}
                onClick={() => toggleScope(scope)}
              >
                <span>{scopes.includes(scope) ? '✓' : '+'}</span>
                {scope}
              </button>
            ))}
          </div>
          </details>

          <label htmlFor="passport-summary">Report summary to encrypt for this organization</label>
          <textarea
            id="passport-summary"
            rows={4}
            placeholder="AI-prepared report or your own summary (encrypted on device)"
            value={summaryText}
            onChange={(e) => setSummaryText(e.target.value)}
          />

          <details className="passport-advanced">
            <summary>Add a check-in code (optional)</summary>
            <label htmlFor="passport-codeword">Optional secret code word (for check-ins)</label>
            <input
              id="passport-codeword"
              type="text"
              placeholder="e.g. bluebird"
              value={codeWord}
              onChange={(e) => setCodeWord(e.target.value)}
            />
          </details>

          <label className="banner-row">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>I consent to share only the selected encrypted scopes for 24 hours.</span>
          </label>

          {createError ? <p role="alert">{createError}</p> : null}

          <button
            type="button"
            disabled={creating || !hasChatReport}
            onClick={() => void handleCreatePassport()}
          >
            {creating ? 'Encrypting & sending…' : 'Encrypt and send this report →'}
          </button>
        </article>

        {created && (
          <article className="panel">
            <div className="banner-row" style={{ gap: '6px', marginBottom: '6px' }}>
              <span className="card-kicker">
                {created.offlineFallback ? 'OFFLINE FALLBACK PASSPORT' : 'SENT TO ORGANIZATION'}
              </span>
              <span className="badge warn">SYNTHETIC DEMO DATA</span>
            </div>
            <h2>Code: {created.api.code}</h2>
            <p>
              Organization: <strong>{created.serviceId}</strong> · Expires:{' '}
              {new Date(created.api.expiresAt).toLocaleString()}
            </p>
            <p className="hint">
              Give this handoff token to the organization (Portal strips the key after{' '}
              <code>#</code> locally so the server never sees it):
            </p>
            <code style={{ overflowWrap: 'anywhere', fontSize: '0.85rem', display: 'block' }}>
              {`${created.api.code}#${created.outOfBandKey}`}
            </code>
            <div className="sp-msg-actions" style={{ marginTop: '0.5rem' }}>
              <button type="button" onClick={() => void copyHandoffString()}>
                {copiedHandoff ? 'Copied code + key!' : 'Copy code + key'}
              </button>
              <button type="button" className="secondary" onClick={() => void handleRevoke()}>
                Revoke &amp; wipe everything
              </button>
            </div>
            <p className="hint">
              <strong>Revoke token (save once):</strong>{' '}
              <code style={{ overflowWrap: 'anywhere' }}>{created.api.revokeToken}</code>
            </p>
            <details>
              <summary className="hint">Full QR JSON payload</summary>
              <code style={{ overflowWrap: 'anywhere', fontSize: '0.78rem', display: 'block' }}>
                {createPassportKeyQrPayload(
                  created.api.code,
                  created.serviceId,
                  created.outOfBandKey,
                )}
              </code>
            </details>
            {revokeMessage ? <p role="status">{revokeMessage}</p> : null}
          </article>
        )}
      </div>

      {savedReferrals.length > 0 && (
        <article
          className="panel"
          aria-label="Saved referral passports"
          style={{ marginTop: '1rem' }}
        >
          <span className="card-kicker">RESTORED FROM ENCRYPTED HISTORY</span>
          <h2>Saved referral codes ({savedReferrals.length})</h2>
          <ul className="sp-report-list">
            {savedReferrals.map((ref) => (
              <li
                key={ref.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>
                  <strong>{ref.code}</strong> · {ref.serviceId} · {ref.status} ·{' '}
                  {new Date(ref.createdAt).toLocaleDateString()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLookupCode(ref.code);
                    setLookupSecret(ref.revokeToken);
                    setLookupKey(ref.outOfBandKey);
                    void syncThread(ref.code, ref.revokeToken, ref.outOfBandKey);
                  }}
                >
                  Load in lookup
                </button>
              </li>
            ))}
          </ul>
        </article>
      )}

      <article className="panel" style={{ marginTop: '1rem' }}>
        <h2>Two-way encrypted communication with organization</h2>
        <p className="hint">
          Paste a handoff token (<code>CODE#KEY</code>) or fill the code, secret, and key to check
          status and exchange encrypted messages.
        </p>
        <div className="banner-row">
          <input
            type="text"
            maxLength={120}
            placeholder="Code (e.g. 2A3B4C or CODE#KEY)"
            aria-label="Passport lookup code"
            value={lookupCode}
            onChange={(e) => {
              const raw = e.target.value;
              const hashIdx = raw.indexOf('#');
              if (hashIdx >= 0) {
                setLookupCode(raw.slice(0, hashIdx).toUpperCase().slice(0, 6));
                setLookupKey(extractOutOfBandKey(raw));
              } else {
                setLookupCode(raw.toUpperCase());
              }
            }}
          />
          <input
            type="text"
            placeholder="Revoke token or codeWord"
            aria-label="Passport lookup secret"
            value={lookupSecret}
            onChange={(e) => setLookupSecret(e.target.value)}
          />
          <input
            type="text"
            placeholder="Out-of-band key"
            aria-label="Out-of-band key"
            value={lookupKey}
            onChange={(e) => setLookupKey(e.target.value)}
          />
          <button
            type="button"
            onClick={() => void syncThread(lookupCode, lookupSecret, lookupKey)}
          >
            Refresh status &amp; messages
          </button>
        </div>

        {statusError ? <p role="alert">{statusError}</p> : null}
        {statusResult ? (
          <p role="status">
            Status: <strong>{statusResult.status}</strong> · Updated:{' '}
            {new Date(statusResult.updatedAt).toLocaleString()}
          </p>
        ) : null}

        <div className="sp-chat-log" aria-live="polite" style={{ marginTop: '0.75rem' }}>
          {messages.length === 0 ? (
            <p className="hint">No follow-up messages yet.</p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`sp-msg ${m.sender === 'survivor' ? 'sp-msg-user' : 'sp-msg-ai'}`}
              >
                <p>
                  <strong>{m.sender === 'survivor' ? 'You' : 'Organization'}:</strong> {m.text}
                </p>
                <small>{new Date(m.createdAt).toLocaleTimeString()}</small>
              </div>
            ))
          )}
        </div>

        <div className="banner-row" style={{ marginTop: '0.75rem' }}>
          <input
            type="text"
            style={{ flex: 1 }}
            placeholder="Write an encrypted message to the organization…"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
          />
          <button
            type="button"
            disabled={sendingMsg || !replyText.trim()}
            onClick={() => void handleSendFollowUp()}
          >
            {sendingMsg ? 'Encrypting…' : 'Send encrypted message'}
          </button>
        </div>
      </article>
    </section>
  );
}
