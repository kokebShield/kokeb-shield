import { ETHIOPIA_SUPPORT_RESOURCES } from '../data/ethiopiaSupport.js';
import type { Language } from '@safe-path/shared';
import { useState } from 'react';
import {
  formatReportPlainText,
  getRequiredProgress,
  toRedactedChecklistPayload,
  type EvidenceFileMeta,
  type ReportBuilderState,
  type ReportDraft,
} from './reportBuilder.js';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_PREFIXES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
];

export function ReportBuilderPanel({
  state,
  language,
  onAddEvidence,
  onUpdateEvidenceDescription,
  onRemoveEvidence,
  onFinishFilesStep,
  onUpdateDraft,
  onConfirmDraft,
  onPauseReport,
  onSaveToVaultOnly,
  onPreparePassport,
}: {
  state: ReportBuilderState;
  language: Language;
  onAddEvidence: (meta: EvidenceFileMeta) => void;
  onUpdateEvidenceDescription: (id: string, description: string) => void;
  onRemoveEvidence: (id: string) => void;
  onFinishFilesStep: () => void;
  onUpdateDraft: (draft: ReportDraft) => void;
  onConfirmDraft: () => void;
  onPauseReport: () => void;
  onSaveToVaultOnly: (draft: ReportDraft) => void;
  onPreparePassport?: (summaryText: string, serviceId?: string) => void;
}) {
  const isAm = language === 'am';
  const progress = getRequiredProgress(state);
  const [fileError, setFileError] = useState<string | null>(null);
  const [showAiSaw, setShowAiSaw] = useState(false);

  // Consent & sharing state (all off by default)
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [shareSections, setShareSections] = useState<{
    summary: boolean;
    incident: boolean;
    evidenceMeta: boolean;
    riskSignals: boolean;
  }>({
    summary: false,
    incident: false,
    evidenceMeta: false,
    riskSignals: false,
  });
  const [consentMsg, setConsentMsg] = useState<string | null>(null);
  const [vaultSavedMsg, setVaultSavedMsg] = useState<string | null>(null);

  if (state.phase === 'idle') return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      if (!ALLOWED_MIME_PREFIXES.includes(file.type)) {
        setFileError(
          isAm
            ? 'የሚፈቀዱት ምስሎች (PNG, JPG, WEBP) እና PDF ፋይሎች ብቻ ናቸው።'
            : 'Only images (PNG, JPG, WEBP) and PDF files are accepted.',
        );
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setFileError(isAm ? 'ፋይሉ ከ10 MB መብለጥ የለበትም።' : 'File size must be under 10 MB.');
        continue;
      }

      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const sha256 = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
      const id = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const addedAt = new Date().toISOString();

      // Store file metadata locally (raw bytes never leave device / never go to AI)
      try {
        localStorage.setItem(
          `cycle_vault_file_meta_${id}`,
          JSON.stringify({
            id,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            sha256,
            addedAt,
          }),
        );
      } catch {
        // Ignore quota errors on local metadata cache
      }

      onAddEvidence({
        id,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        sha256,
        addedAt,
        description: '',
      });
    }
    e.target.value = '';
  };

  const downloadNeutralRecord = (draft: ReportDraft) => {
    const plain = formatReportPlainText(draft);
    const blob = new Blob([plain], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notes-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSharePassport = (draft: ReportDraft) => {
    if (!selectedRecipientId) {
      setConsentMsg(
        isAm
          ? 'መጀመሪያ ተቀባይ ድርጅት ይምረጡ (ምንም ካልመረጡ ምንም ነገር አይላክም)።'
          : 'Select a recipient first. Nothing is shared when no recipient is selected.',
      );
      return;
    }
    const chosenLines: string[] = [draft.title, draft.cover_note];
    if (shareSections.summary) chosenLines.push(`Summary: ${draft.summary}`);
    if (shareSections.incident) {
      chosenLines.push(
        `Date: ${draft.incident.date} | Place: ${draft.incident.location_general} | Relationship: ${draft.parties.relationship}`,
      );
      chosenLines.push(`Help Requested: ${draft.help_requested.join(', ')}`);
    }
    if (shareSections.evidenceMeta && draft.evidence.length > 0) {
      chosenLines.push(
        `Evidence Metadata: ${draft.evidence.map((ev) => `${ev.fileType} (${ev.sha256.slice(0, 12)}...)`).join('; ')}`,
      );
    }
    if (shareSections.riskSignals && draft.risk_signals.length > 0) {
      chosenLines.push(`Risk Signals: ${draft.risk_signals.map((r) => r.signal).join(', ')}`);
    }
    if (chosenLines.length <= 2) {
      setConsentMsg(
        isAm
          ? 'ቢያንስ አንድ የመረጃ ክፍል ይምረጡ ወይም "በVault ብቻ አስቀምጥ" የሚለውን ይጠቀሙ።'
          : 'Select at least one section to share, or save to the Evidence Vault only.',
      );
      return;
    }
    setConsentMsg(null);
    onPreparePassport?.(chosenLines.join('\n\n'), selectedRecipientId);
  };

  return (
    <div
      className="sp-report-card"
      style={{ marginTop: '12px' }}
      aria-label="Guided report builder"
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          marginBottom: '8px',
        }}
      >
        <strong>
          {isAm ? 'የሚስጥራዊ ሪፖርት አዘጋጅ' : 'Guided Report Builder'} ·{' '}
          <span className="badge ai">
            {isAm
              ? `${progress.completed} ከ ${progress.total} አስፈላጊ ነጥቦች`
              : `${progress.completed} of ${progress.total} required items`}
          </span>
        </strong>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="sp-chip-btn" onClick={() => setShowAiSaw((v) => !v)}>
            {showAiSaw
              ? isAm
                ? 'AI ያየውን ደብቅ'
                : 'Hide what AI saw'
              : isAm
                ? 'AI ምን አየ?'
                : 'What the AI saw'}
          </button>
          <button type="button" className="sp-chip-btn" onClick={onPauseReport}>
            {isAm ? 'አቁም / በኋላ ቀጥል' : 'Pause & save draft'}
          </button>
        </div>
      </div>

      {showAiSaw && (
        <div
          style={{
            padding: '10px',
            borderRadius: '8px',
            background: 'rgba(15, 23, 42, 0.5)',
            fontSize: '0.85rem',
            marginBottom: '10px',
          }}
        >
          <strong>
            {isAm
              ? 'ወደ AI የሚላከው የተጸዳ መረጃ ብቻ፡'
              : 'Only this redacted data & file metadata can leave your device:'}
          </strong>
          <pre style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0', fontSize: '0.8rem' }}>
            {JSON.stringify(
              {
                checklist: toRedactedChecklistPayload(state),
                evidence_metadata: state.evidence.map((ev) => ({
                  fileType: ev.mimeType,
                  addedAt: ev.addedAt,
                  description: ev.description,
                  sha256: ev.sha256,
                })),
              },
              null,
              2,
            )}
          </pre>
        </div>
      )}

      {state.phase === 'collecting_files' && (
        <div>
          <p>
            {isAm
              ? 'ፎቶዎች፣ የመልዕክት ስክሪንሾቶች ወይም የህክምና ወረቀቶች ካሉዎት እዚህ ማከል ይችላሉ። ፋይሎች በመሳሪያዎ ውስጥ በሚስጥር ብቻ ይቀመጣሉ—ወደ ሰርቨር ወይም AI በፍጹም አይላኩም።'
              : 'If you have photos, screenshots, or medical papers, you can attach them here or skip. Files stay encrypted on your device only—never sent to the AI or server.'}
          </p>
          <p className="hint">
            {isAm
              ? 'ማሳሰቢያ፡ በተጋራ ስልክ ላይ ፋይሎችን ማስቀመጥ አደጋ ሊኖረው ስለሚችል በVault ውስጥ ብቻ እንዲቀመጡ ማድረግ ይችላሉ።'
              : 'Safety note: Storing files on a shared phone can carry risk; vault-only metadata keeps hashes local.'}
          </p>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
            multiple
            onChange={(e) => void handleFileChange(e)}
            style={{ marginBottom: '8px' }}
          />
          {fileError && <p className="hint">{fileError}</p>}

          {state.evidence.map((ev) => (
            <div
              key={ev.id}
              style={{
                padding: '8px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                borderRadius: '8px',
                marginBottom: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span>
                  <b>{ev.fileName}</b> ({ev.mimeType}) · SHA-256:{' '}
                  <code>{ev.sha256.slice(0, 14)}…</code>
                </span>
                <button
                  type="button"
                  className="sp-chip-btn"
                  onClick={() => onRemoveEvidence(ev.id)}
                >
                  {isAm ? 'አስወግድ' : 'Remove'}
                </button>
              </div>
              <input
                type="text"
                value={ev.description}
                onChange={(e) => onUpdateEvidenceDescription(ev.id, e.target.value)}
                placeholder={
                  isAm
                    ? 'አጭር መግለጫ ይጻፉ (ለምሳሌ፡ የጉዳት ፎቶ)'
                    : 'One-line description (e.g. screenshot of threat)'
                }
                style={{ width: '100%', marginTop: '6px' }}
              />
            </div>
          ))}

          <div className="sp-msg-actions">
            <button type="button" className="sp-chat-send" onClick={onFinishFilesStep}>
              {state.evidence.length > 0
                ? isAm
                  ? 'ወደ ማረጋገጫ ቀጥል'
                  : 'Continue to completeness check'
                : isAm
                  ? 'ፋይል የለኝም / ዝለል'
                  : 'Skip files & continue'}
            </button>
          </div>
        </div>
      )}

      {state.phase === 'reviewing' && state.draft && (
        <div>
          <p>
            <strong>
              {isAm
                ? 'እባክዎ ረቂቁን ይመልከቱ። ማንኛውንም ክፍል ማስተካከል ይችላሉ። ይህ ትክክል ነው? ምን መቀየር ይፈልጋሉ?'
                : 'Please review your draft. You can edit any field below. Is this correct? What would you like to change?'}
            </strong>
          </p>
          <p className="hint">{state.draft.cover_note}</p>

          <label style={{ display: 'block', marginBottom: '8px' }}>
            <span>{isAm ? 'ማጠቃለያ (Summary)' : 'Summary'}</span>
            <textarea
              rows={3}
              value={state.draft.summary}
              onChange={(e) => onUpdateDraft({ ...state.draft!, summary: e.target.value })}
              style={{ width: '100%' }}
            />
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '8px',
            }}
          >
            <label>
              <span>{isAm ? 'ቀን / ጊዜ' : 'Date / Timing'}</span>
              <input
                type="text"
                value={state.draft.incident.date}
                onChange={(e) =>
                  onUpdateDraft({
                    ...state.draft!,
                    incident: { ...state.draft!.incident, date: e.target.value },
                  })
                }
                style={{ width: '100%' }}
              />
            </label>
            <label>
              <span>{isAm ? 'አጠቃላይ ቦታ' : 'General Place'}</span>
              <input
                type="text"
                value={state.draft.incident.location_general}
                onChange={(e) =>
                  onUpdateDraft({
                    ...state.draft!,
                    incident: { ...state.draft!.incident, location_general: e.target.value },
                  })
                }
                style={{ width: '100%' }}
              />
            </label>
            <label>
              <span>{isAm ? 'ግንኙነት' : 'Relationship'}</span>
              <input
                type="text"
                value={state.draft.parties.relationship}
                onChange={(e) =>
                  onUpdateDraft({
                    ...state.draft!,
                    parties: { ...state.draft!.parties, relationship: e.target.value },
                  })
                }
                style={{ width: '100%' }}
              />
            </label>
          </div>

          {state.draft.risk_signals.length > 0 && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
              <input
                type="checkbox"
                checked={state.draft.includeRiskSignals}
                onChange={(e) =>
                  onUpdateDraft({ ...state.draft!, includeRiskSignals: e.target.checked })
                }
              />
              <span>
                {isAm
                  ? 'በራስዎ ቃል የተደገፉ የአደጋ ምልክቶችን አካትት'
                  : 'Include explainable risk signals backed by your quoted words'}
              </span>
            </label>
          )}

          <div className="sp-msg-actions" style={{ marginTop: '10px' }}>
            <button type="button" className="sp-chat-send" onClick={onConfirmDraft}>
              {isAm ? 'አዎ፣ ትክክል ነው — አስቀምጥ ወይም አጋራ' : 'Confirm draft & choose sharing'}
            </button>
          </div>
        </div>
      )}

      {(state.phase === 'consenting' || state.phase === 'done') && state.draft && (
        <div>
          <p>
            <strong>
              {isAm
                ? 'ሪፖርትዎ ተረጋግጧል። ማን እንደሚያየው እና ምን እንደሚጋራ እርስዎ ይወስናሉ (በነባሪ ሁሉም ዝግ ነው)።'
                : 'Your draft is confirmed. Choose what to save or share (all sharing options start off by default).'}
            </strong>
          </p>

          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', marginBottom: '6px' }}>
              <span>{isAm ? 'ተቀባይ ድርጅት ይምረጡ (አማራጭ)' : 'Select recipient (optional)'}</span>
              <select
                value={selectedRecipientId}
                onChange={(e) => setSelectedRecipientId(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="">
                  {isAm ? '— ማንንም አልመረጥኩም (አይጋራም) —' : '— None selected (share nothing) —'}
                </option>
                {ETHIOPIA_SUPPORT_RESOURCES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.city})
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.9rem' }}>
              <label>
                <input
                  type="checkbox"
                  checked={shareSections.summary}
                  onChange={(e) => setShareSections((s) => ({ ...s, summary: e.target.checked }))}
                />{' '}
                {isAm ? 'ማጠቃለያ' : 'Summary'}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={shareSections.incident}
                  onChange={(e) => setShareSections((s) => ({ ...s, incident: e.target.checked }))}
                />{' '}
                {isAm ? 'የሁኔታ ዝርዝር' : 'Incident details'}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={shareSections.evidenceMeta}
                  onChange={(e) =>
                    setShareSections((s) => ({ ...s, evidenceMeta: e.target.checked }))
                  }
                />{' '}
                {isAm ? 'የፋይል ማስረጃ (Hash ብቻ)' : 'Evidence metadata'}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={shareSections.riskSignals}
                  onChange={(e) =>
                    setShareSections((s) => ({ ...s, riskSignals: e.target.checked }))
                  }
                />{' '}
                {isAm ? 'የአደጋ ምልክቶች' : 'Risk signals'}
              </label>
            </div>
          </div>

          {consentMsg && (
            <div
              role="alert"
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                background: 'rgba(217, 119, 6, 0.16)',
                border: '1px solid rgba(217, 119, 6, 0.5)',
                marginBottom: '8px',
                fontSize: '0.9rem',
              }}
            >
              {consentMsg}
            </div>
          )}
          {vaultSavedMsg && (
            <div
              role="status"
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                marginBottom: '8px',
                fontSize: '0.9rem',
              }}
            >
              {vaultSavedMsg}
            </div>
          )}
          <p className="hint">
            {isAm
              ? 'ማሳሰቢያ፡ በተጋራ ስልክ ላይ ፋይል ማውረድ ሌሎች እንዲያዩት ሊያደርግ ይችላል። በVault ብቻ ማስቀመጥ ይችላሉ።'
              : 'Reminder: Downloading a file onto a shared phone may be seen by others. Vault-only storage stays encrypted.'}
          </p>

          <div className="sp-msg-actions">
            <button
              type="button"
              className="sp-chat-send"
              onClick={() => {
                setConsentMsg(null);
                onSaveToVaultOnly(state.draft!);
                setVaultSavedMsg(
                  isAm
                    ? 'ሪፖርቱ በመሳሪያዎ Encrypted Evidence Vault ውስጥ ተቀምጧል።'
                    : 'Saved to your encrypted Evidence Vault on this device.',
                );
              }}
            >
              {isAm ? 'በVault ውስጥ ብቻ አስቀምጥ' : 'Save to Vault only'}
            </button>
            <button type="button" onClick={() => downloadNeutralRecord(state.draft!)}>
              {isAm ? 'በግልጽ ስም አውርድ (.txt)' : 'Download neutral file (.txt)'}
            </button>
            {onPreparePassport && (
              <button
                type="button"
                className="talk-person"
                onClick={() => handleSharePassport(state.draft!)}
              >
                {isAm ? 'በTell-Once Passport አጋራ →' : 'Share via Tell-Once Passport →'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
