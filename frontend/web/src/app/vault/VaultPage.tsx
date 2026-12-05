import type { ReceiptSignResponse } from '@safe-path/shared';
import { useState } from 'react';
import { createApiClient } from '../../lib/api.js';
import type { SavedPrivateNote } from '../../lib/crypto/survivorHistoryStore.js';
import { deriveVaultKey, encryptVaultRecord } from '../../lib/crypto/vault.js';

export function VaultPage({
  savedNotes = [],
  historyUnlocked = false,
  onSaveNoteToHistory,
}: {
  savedNotes?: SavedPrivateNote[];
  historyUnlocked?: boolean;
  onSaveNoteToHistory?: (entry: SavedPrivateNote) => void;
}) {
  const [note, setNote] = useState('');
  const [pin, setPin] = useState('');
  const [receiptHash, setReceiptHash] = useState<string | null>(null);
  const [receiptTime, setReceiptTime] = useState<string | null>(null);
  const [signedReceipt, setSignedReceipt] = useState<ReceiptSignResponse | null>(null);
  const [signedSource, setSignedSource] = useState<'live' | 'fallback' | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const createReceiptAndSave = async () => {
    if (!note.trim()) {
      setStatusMsg('Write a short note first.');
      return;
    }
    const usePinCopy = pin.length > 0 || !historyUnlocked;
    if (usePinCopy && pin.length < 6) {
      setStatusMsg('Use at least 6 characters for the local vault passphrase.');
      return;
    }

    const encoded = new TextEncoder().encode(note);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    const hashHex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    );
    const timestamp = new Date().toISOString();

    if (usePinCopy) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await deriveVaultKey(pin, salt);
      const encrypted = await encryptVaultRecord(key, {
        note,
        hashHex,
        timestamp,
      });
      const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
      localStorage.setItem(
        'cycle_notes_enc',
        JSON.stringify({
          salt: toBase64(salt),
          iv: toBase64(encrypted.iv),
          ciphertext: toBase64(new Uint8Array(encrypted.ciphertext)),
        }),
      );
    }

    onSaveNoteToHistory?.({
      id: `note-${Date.now()}`,
      note: note.trim(),
      hashHex,
      timestamp,
    });

    setReceiptHash(hashHex);
    setReceiptTime(timestamp);
    setSignedReceipt(null);
    setSignedSource(null);
    setNote('');
    setPin('');
    setStatusMsg(
      historyUnlocked
        ? 'Encrypted in IndexedDB history on this device. Evidence hash generated locally.'
        : 'Encrypted on this device. Evidence hash generated locally.',
    );
  };

  const signHashWithServer = async () => {
    if (!receiptHash || !receiptTime) return;
    let fellBack = false;
    const client = createApiClient({
      onFallback: () => {
        fellBack = true;
      },
    });
    const signed = await client.signReceipt({
      hash: receiptHash,
      clientTimestamp: receiptTime,
    });
    setSignedReceipt(signed);
    setSignedSource(fellBack ? 'fallback' : 'live');
  };

  return (
    <section aria-label="Encrypted vault and evidence receipt">
      <div className="banner-row">
        <span className="badge">Keys stay on device</span>
        <span className="badge">Optional hash-only Ed25519 stamp</span>
      </div>
      <h1>Private record &amp; evidence receipt</h1>
      <p className="notice">
        Record what happened in your own words. Your note stays encrypted on this device; only the
        SHA-256 digest can optionally be sent for an Ed25519 timestamp signature.
      </p>

      <div className="panel">
        <label htmlFor="vault-note">Private record</label>
        <textarea
          id="vault-note"
          rows={4}
          placeholder="Date, time, what happened (stored encrypted on this device only)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <label htmlFor="vault-pass">
          {historyUnlocked
            ? 'Optional extra passphrase (leave blank to use your Protected PIN Vault)'
            : 'Vault passphrase (min 6 chars)'}
        </label>
        <input
          id="vault-pass"
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          autoComplete="off"
        />
        <button type="button" onClick={() => void createReceiptAndSave()}>
          Encrypt on device &amp; generate receipt
        </button>
        {statusMsg && <p role="status">{statusMsg}</p>}
      </div>

      {savedNotes.length > 0 && (
        <article className="panel" aria-label="Saved encrypted notes" style={{ marginTop: '1rem' }}>
          <span className="card-kicker">RESTORED FROM ENCRYPTED INDEXEDDB</span>
          <h2>Saved private notes ({savedNotes.length})</h2>
          <ul className="sp-report-list">
            {savedNotes.map((entry) => (
              <li key={entry.id}>
                <p style={{ margin: '0 0 4px' }}>{entry.note}</p>
                <small style={{ opacity: 0.8 }}>
                  {new Date(entry.timestamp).toLocaleString()} · SHA-256:{' '}
                  {entry.hashHex.slice(0, 16)}…
                </small>
              </li>
            ))}
          </ul>
        </article>
      )}

      {receiptHash && (
        <article className="panel">
          <span className="card-kicker">LOCAL SHA-256 EVIDENCE RECEIPT</span>
          <h2>Timestamp: {receiptTime}</h2>
          <p style={{ overflowWrap: 'anywhere' }}>
            <strong>SHA-256:</strong> {receiptHash}
          </p>
          <button type="button" onClick={() => void signHashWithServer()}>
            Stamp digest with Ed25519 receipt server (hash only)
          </button>
          {signedReceipt && (
            <div style={{ marginTop: '0.75rem' }}>
              <span className="badge warn">
                {signedSource === 'live'
                  ? 'LIVE ED25519 SIGNATURE'
                  : 'OFFLINE/503 FALLBACK (CONFIGURE RECEIPT_PRIVATE_KEY)'}
              </span>
              <p className="hint" style={{ overflowWrap: 'anywhere' }}>
                Key ID: <code>{signedReceipt.keyId}</code> · Signed at: {signedReceipt.signedAt}
                <br />
                Signature: <code>{signedReceipt.signature}</code>
              </p>
            </div>
          )}
        </article>
      )}
    </section>
  );
}
