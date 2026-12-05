// OWNER: Sosi & Elsa | TASK: C1 / B2 / B4 / B6 / B7
import type { Language } from '@safe-path/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clearActiveSessionCode, getActiveSessionCode, setActiveSessionCode } from '../boot.js';
import { KokebLogo, PasswordEyeIcon } from '../components/KokebLogo.js';
import { initAutoLock } from '../lib/autoLock.js';
import {
  createEmptyHistorySnapshot,
  deleteEncryptedHistory,
  lockSurvivorHistorySession,
  rekeySurvivorHistory,
  saveSurvivorHistory,
  unlockSurvivorHistory,
  type SavedCareProgress,
  type SavedChatMessage,
  type SavedPrivateNote,
  type SavedReferralRecord,
  type SurvivorHistorySnapshot,
} from '../lib/crypto/survivorHistoryStore.js';
import { getLocaleUi, isTranslationPending } from '../lib/i18n.js';
import {
  clearDualPinStore,
  hashPin,
  loadDualPinStore,
  saveDualPinStore,
  validatePinFormat,
} from '../lib/pinCrypto.js';
import { initShakeToExit, quickExit } from '../lib/quickExit.js';
import { wipeLocalData } from '../lib/wipe.js';
import { CarePage } from './care/CarePage.js';
import { DirectoryPage } from './directory/DirectoryPage.js';
import { HelperPage, type TimingStatus } from './helper/HelperPage.js';
import { PassportPage } from './passport/PassportPage.js';
import { UssdRoadmapCard } from './components/UssdRoadmapCard.js';
import { RightsPage } from './rights/RightsPage.js';
import { PrivacyNotice } from './trust/PrivacyNotice.js';
import { VaultPage } from './vault/VaultPage.js';
import { ProfessionalChatPage } from './professional/ProfessionalChatPage.js';
import { UssdDemoPage } from './ussd/UssdDemoPage.js';

type View =
  | 'helper'
  | 'care'
  | 'directory'
  | 'professionals'
  | 'ussd'
  | 'more'
  | 'passport'
  | 'rights'
  | 'vault'
  | 'trust';

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem('cycle_lang') ?? localStorage.getItem('calc_plus_lang');
    if (saved === 'en' || saved === 'am' || saved === 'om' || saved === 'ti') {
      return saved;
    }
  } catch {
    // Ignore storage access errors.
  }
  return 'en';
}

function getInitialTheme(): 'night' | 'light' {
  try {
    return localStorage.getItem('cycle_theme') === 'night' ? 'night' : 'light';
  } catch {
    return 'light';
  }
}

function Header({
  onExit,
  view,
  setView,
  theme,
  onToggleTheme,
  language,
  onChangeLanguage,
}: {
  onExit: () => void;
  view: View;
  setView: (view: View) => void;
  theme: 'night' | 'light';
  onToggleTheme: () => void;
  language: Language;
  onChangeLanguage: (lang: Language) => void;
}) {
  const ui = getLocaleUi(language);
  const isMoreActive = ['more', 'passport', 'rights', 'vault', 'trust', 'picture_cards'].includes(
    view,
  );
  const links: [View, string, boolean][] = [
    ['helper', ui.helper.title, view === 'helper'],
    ['ussd', 'Phone USSD', view === 'ussd'],
    ['care', ui.nav.care, view === 'care'],
    ['directory', ui.nav.support, view === 'directory'],
    ['more', ui.nav.more, isMoreActive],
  ];

  return (
    <header className="site-header">
      <div className="brand">
        <KokebLogo size={28} />
        <strong>Kokeb (ኮከብ)</strong>
      </div>
      <nav className="top-nav" aria-label="Main navigation">
        {links.map(([target, label, active]) => (
          <button
            key={target}
            type="button"
            className={active ? 'selected' : ''}
            aria-current={active ? 'page' : undefined}
            onClick={() => setView(target)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="header-actions">
        <select
          aria-label="App language"
          className="lang-select"
          value={language}
          onChange={(e) => onChangeLanguage(e.target.value as Language)}
        >
          <option value="en">EN</option>
          <option value="am">አማርኛ</option>
          <option value="om">Afaan Oromoo (Draft)</option>
          <option value="ti">ትግርኛ (Draft)</option>
        </select>
        <button
          type="button"
          className="sp-theme-btn"
          aria-label={theme === 'night' ? 'Switch to light mode' : 'Switch to night mode'}
          onClick={onToggleTheme}
        >
          {theme === 'night' ? 'Light' : 'Night'}
        </button>
        <button type="button" className="exit" onClick={onExit}>
          {ui.actions.exit}
        </button>
      </div>
    </header>
  );
}

function Footer({
  view,
  setView,
  onExit,
}: {
  view: View;
  setView: (view: View) => void;
  onExit: () => void;
}) {
  const isMore = ['more', 'passport', 'rights', 'vault', 'trust'].includes(view);
  return (
    <>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={view === 'helper' ? 'selected' : ''}
          onClick={() => setView('helper')}
        >
          Chat
        </button>
        <button
          type="button"
          className={view === 'ussd' ? 'selected' : ''}
          onClick={() => setView('ussd')}
        >
          USSD
        </button>
        <button
          type="button"
          className={view === 'care' ? 'selected' : ''}
          onClick={() => setView('care')}
        >
          Care
        </button>
        <button
          type="button"
          className={view === 'directory' ? 'selected' : ''}
          onClick={() => setView('directory')}
        >
          Support
        </button>
        <button type="button" className={isMore ? 'selected' : ''} onClick={() => setView('more')}>
          More
        </button>
      </nav>
      <footer className="site-footer">
        <div className="site-footer-main">
          <div className="site-footer-brand">
            <div className="site-footer-mark" aria-hidden="true">
              ✦
            </div>
            <div>
              <strong>Kokeb (ኮከብ)</strong>
              <p>Quiet support, wherever you are.</p>
            </div>
          </div>
          <p className="site-footer-note">
            Your choices stay in your control. Quick Exit returns to the calendar; it does not erase
            browser history or device logs.
          </p>
          <button type="button" className="site-footer-exit" onClick={onExit}>
            Quick Exit
          </button>
        </div>
        <div className="site-footer-links">
          <div>
            <span className="site-footer-heading">Find support</span>
            <button type="button" onClick={() => setView('helper')}>
              Help Chat
            </button>
            <button type="button" onClick={() => setView('professionals')}>
              Talk to a professional
            </button>
            <button type="button" onClick={() => setView('directory')}>
              Support directory
            </button>
          </div>
          <div>
            <span className="site-footer-heading">Tools</span>
            <button type="button" onClick={() => setView('ussd')}>
              Phone USSD
            </button>
            <button type="button" onClick={() => setView('care')}>
              Care and guidance
            </button>
            <button type="button" onClick={() => setView('more')}>
              Private tools
            </button>
          </div>
          <div>
            <span className="site-footer-heading">Privacy</span>
            <button type="button" onClick={() => setView('trust')}>
              Privacy and device data
            </button>
            <button type="button" onClick={() => setView('rights')}>
              Your rights
            </button>
            <span className="site-footer-status">
              <span aria-hidden="true">●</span> Built for safer choices
            </span>
          </div>
        </div>
        <div className="site-footer-bottom">
          <span>© {new Date().getFullYear()} Kokeb</span>
          <span>Reviewed information · No automatic calls or messages</span>
        </div>
      </footer>
    </>
  );
}

export default function ProtectedApp({
  initialPasscode,
  onQuickExitOverride,
  customIdb,
}: {
  initialPasscode?: string;
  onQuickExitOverride?: () => void;
  customIdb?: IDBFactory;
} = {}) {
  const effectivePasscode = initialPasscode ?? getActiveSessionCode() ?? undefined;
  const [view, setView] = useState<View>('helper');
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [theme, setTheme] = useState<'night' | 'light'>(getInitialTheme);
  const [timingModalOpen, setTimingModalOpen] = useState(true);
  const [timingStatus, setTimingStatus] = useState<TimingStatus>(null);
  const [passportDraft, setPassportDraft] = useState('');
  const [passportTargetServiceId, setPassportTargetServiceId] = useState('');

  // Persistent anonymous encrypted history in IndexedDB (key kept in memory only while unlocked)
  const [historySnapshot, setHistorySnapshot] = useState<SurvivorHistorySnapshot>(() =>
    createEmptyHistorySnapshot(true),
  );
  const [historyUnlocked, setHistoryUnlocked] = useState(false);
  const [historyLockedError, setHistoryLockedError] = useState('');
  const [historyHydratedVersion, setHistoryHydratedVersion] = useState(0);
  const snapshotRef = useRef(historySnapshot);
  snapshotRef.current = historySnapshot;

  // Settings inside More Tools (moved out of calendar)
  const [newPin, setNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [pinStatus, setPinStatus] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleQuickExit = useCallback(() => {
    lockSurvivorHistorySession();
    clearActiveSessionCode();
    setHistoryUnlocked(false);
    setHistorySnapshot(createEmptyHistorySnapshot(true));
    if (onQuickExitOverride) {
      onQuickExitOverride();
    } else {
      quickExit();
    }
  }, [onQuickExitOverride]);

  useEffect(() => {
    if (!effectivePasscode) return;
    let active = true;
    void unlockSurvivorHistory(effectivePasscode, customIdb)
      .then(({ snapshot, existed }) => {
        if (!active) return;
        const current = snapshotRef.current;
        const hydrated = existed
          ? {
              ...snapshot,
              chatHistory:
                snapshot.chatHistory.length > 0 ? snapshot.chatHistory : current.chatHistory,
              userMessages:
                snapshot.userMessages.length > 0 ? snapshot.userMessages : current.userMessages,
              notes: snapshot.notes.length > 0 ? snapshot.notes : current.notes,
              referrals: snapshot.referrals.length > 0 ? snapshot.referrals : current.referrals,
              timingStatus: snapshot.timingStatus ?? current.timingStatus,
              careProgress:
                current.careProgress.reminders.length > snapshot.careProgress.reminders.length
                  ? current.careProgress
                  : snapshot.careProgress,
            }
          : current;
        snapshotRef.current = hydrated;
        setHistorySnapshot(hydrated);
        setHistoryUnlocked(true);
        setHistoryLockedError('');
        setHistoryHydratedVersion((v) => v + 1);
        if (hydrated.timingStatus) {
          setTimingStatus(hydrated.timingStatus);
          setTimingModalOpen(false);
        }
        if (
          hydrated.approved &&
          (hydrated.chatHistory.length > 0 ||
            hydrated.notes.length > 0 ||
            hydrated.referrals.length > 0 ||
            hydrated.timingStatus)
        ) {
          void saveSurvivorHistory(hydrated, customIdb).catch(() => undefined);
        }
      })
      .catch(() => {
        if (!active) return;
        setHistoryUnlocked(false);
        setHistoryLockedError('Protected records remain locked for this session.');
      });
    return () => {
      active = false;
      lockSurvivorHistorySession();
    };
  }, [effectivePasscode, customIdb]);

  const commitHistoryUpdate = useCallback(
    (updater: (prev: SurvivorHistorySnapshot) => SurvivorHistorySnapshot) => {
      const next = updater(snapshotRef.current);
      snapshotRef.current = next;
      setHistorySnapshot(next);
      if (historyUnlocked && next.approved) {
        void saveSurvivorHistory(next, customIdb).catch(() => undefined);
      }
    },
    [historyUnlocked, customIdb],
  );

  const handleHistoryChatChange = useCallback(
    (
      chatHistory: SavedChatMessage[],
      userMessages: string[],
      situationSummary?: typeof historySnapshot.situationSummary,
      reportDraft?: typeof historySnapshot.reportDraft,
    ) => {
      commitHistoryUpdate((prev) => ({
        ...prev,
        chatHistory,
        userMessages,
        ...(situationSummary ? { situationSummary } : {}),
        ...(reportDraft ? { reportDraft } : {}),
      }));
    },
    [commitHistoryUpdate],
  );

  const handleCareProgressChange = useCallback(
    (careProgress: SavedCareProgress) => {
      commitHistoryUpdate((prev) => ({ ...prev, careProgress }));
    },
    [commitHistoryUpdate],
  );

  const handleSaveNoteToHistory = useCallback(
    (entry: SavedPrivateNote) => {
      commitHistoryUpdate((prev) => ({
        ...prev,
        notes: [entry, ...prev.notes],
      }));
    },
    [commitHistoryUpdate],
  );

  const handleSaveReferral = useCallback(
    (record: SavedReferralRecord) => {
      commitHistoryUpdate((prev) => ({
        ...prev,
        referrals: [record, ...prev.referrals.filter((r) => r.code !== record.code)],
      }));
    },
    [commitHistoryUpdate],
  );

  const handleToggleHistoryApproval = useCallback(
    (approved: boolean) => {
      const next: SurvivorHistorySnapshot = { ...snapshotRef.current, approved };
      snapshotRef.current = next;
      setHistorySnapshot(next);
      if (historyUnlocked && approved) {
        void saveSurvivorHistory(next, customIdb).catch(() => undefined);
      }
    },
    [historyUnlocked, customIdb],
  );

  const updateTimingStatus = useCallback(
    (status: TimingStatus) => {
      setTimingStatus(status);
      commitHistoryUpdate((prev) => ({ ...prev, timingStatus: status }));
    },
    [commitHistoryUpdate],
  );

  const setLanguage = (next: Language) => {
    setLanguageState(next);
    try {
      localStorage.setItem('cycle_lang', next);
      localStorage.removeItem('calc_plus_lang');
    } catch {
      // Ignore storage errors.
    }
  };

  const saveNewPin = async () => {
    const err = validatePinFormat(newPin);
    if (err) {
      setPinStatus(err);
      return;
    }
    const currentStore = loadDualPinStore();
    try {
      const nextSafe = await hashPin(newPin);
      if (currentStore) {
        saveDualPinStore({ safe: nextSafe, duress: currentStore.duress });
      } else {
        const fallbackDuress = await hashPin('7391');
        saveDualPinStore({ safe: nextSafe, duress: fallbackDuress });
      }
      if (historyUnlocked) {
        await rekeySurvivorHistory(newPin, snapshotRef.current, customIdb);
      }
      setActiveSessionCode(newPin);
      localStorage.setItem('cycle_configured', '1');
      setNewPin('');
      setPinStatus('Protected passcode updated.');
    } catch {
      setPinStatus('Could not update passcode.');
    }
  };

  const resetAllPinsAndSettings = () => {
    clearDualPinStore();
    try {
      localStorage.removeItem('calc_plus_lang');
      localStorage.removeItem('cycle_theme');
      localStorage.removeItem('cycle_diary_entries_v1');
      localStorage.removeItem('cycle_care_reminders_v1');
    } catch {
      // Ignore storage errors.
    }
    void deleteEncryptedHistory(customIdb).catch(() => undefined);
    setConfirmReset(false);
    handleQuickExit();
  };

  const toggleTheme = () => {
    const next = theme === 'night' ? 'light' : 'night';
    setTheme(next);
    try {
      localStorage.setItem('cycle_theme', next);
    } catch {
      // Ignore storage errors.
    }
  };

  useEffect(() => {
    const stopAutoLock = initAutoLock(handleQuickExit, 5 * 60 * 1000);
    const supportsMotion =
      'DeviceMotionEvent' in window &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const stopShakeExit = supportsMotion ? initShakeToExit(handleQuickExit) : () => undefined;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleQuickExit();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      stopAutoLock();
      stopShakeExit();
      window.removeEventListener('keydown', handleEscape);
    };
  }, [handleQuickExit]);

  return (
    <main className="protected" data-theme={theme}>
      <Header
        onExit={handleQuickExit}
        view={view}
        setView={setView}
        theme={theme}
        onToggleTheme={toggleTheme}
        language={language}
        onChangeLanguage={setLanguage}
      />

      {isTranslationPending(language) && (
        <p className="notice" role="status">
          {getLocaleUi(language).badges.translation_pending} ({language})
        </p>
      )}

      <div className="sp-content">
        {historyLockedError && (
          <p className="notice" role="alert">
            {historyLockedError}
          </p>
        )}

        {view === 'helper' && (
          <HelperPage
            language={language}
            timingStatus={timingStatus}
            onNavigate={(target) => setView(target)}
            onTalkToPerson={() => setView('directory')}
            onTalkToProfessional={() => setView('professionals')}
            onOpenUssd={() => setView('ussd')}
            onOpenCare={() => setView('care')}
            onOpenMore={() => setView('more')}
            savedMessages={historySnapshot.chatHistory}
            savedUserHistory={historySnapshot.userMessages}
            {...(historySnapshot.situationSummary
              ? { savedSituationSummary: historySnapshot.situationSummary }
              : {})}
            {...(historySnapshot.reportDraft
              ? { savedReportDraft: historySnapshot.reportDraft }
              : {})}
            historyHydratedVersion={historyHydratedVersion}
            historyApproved={historySnapshot.approved}
            onToggleHistoryApproval={handleToggleHistoryApproval}
            onHistoryChange={handleHistoryChatChange}
            onSaveVaultNote={handleSaveNoteToHistory}
            onPreparePassport={(summaryText, serviceId) => {
              setPassportDraft(summaryText);
              setPassportTargetServiceId(serviceId ?? '');
              setView('passport');
            }}
          />
        )}

        {view === 'professionals' && (
          <ProfessionalChatPage onBack={() => setView('helper')} onQuickExit={quickExit} />
        )}

        {view === 'ussd' && (
          <UssdDemoPage onBack={() => setView('helper')} onQuickExit={quickExit} />
        )}

        {view === 'care' && (
          <CarePage
            language={language}
            onTalkToPerson={() => setView('directory')}
            initialCareProgress={historySnapshot.careProgress}
            historyHydratedVersion={historyHydratedVersion}
            onCareProgressChange={handleCareProgressChange}
          />
        )}
        {view === 'directory' && (
          <DirectoryPage
            language={language}
            onRouteToOrg={(serviceId) => {
              setPassportTargetServiceId(serviceId);
              setView('passport');
            }}
          />
        )}

        {view === 'more' && (
          <section aria-label="More options">
            <h1>More tools</h1>
            <p className="notice">
              Manage your language, calendar passcode, and optional private tools.
            </p>

            <div className="sp-settings-card">
              <p className="card-kicker">LANGUAGE &amp; PASSCODE SETTINGS</p>
              <div className="sp-settings-row">
                <div className="sp-settings-field">
                  <label htmlFor="sp-lang">Language</label>
                  <select
                    id="sp-lang"
                    aria-label="Language"
                    className="lang-select"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as Language)}
                  >
                    <option value="en">English</option>
                    <option value="am">አማርኛ (Amharic)</option>
                    <option value="om">Afaan Oromoo</option>
                    <option value="ti">ትግርኛ (Tigrinya)</option>
                  </select>
                </div>

                <div className="sp-settings-field">
                  <label htmlFor="sp-new-pin">Change protected passcode (4–6 digits)</label>
                  <div className="sp-pass-wrap">
                    <input
                      id="sp-new-pin"
                      type={showNewPin ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="New 4–6 digit passcode"
                      value={newPin}
                      onChange={(e) => {
                        setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setPinStatus('');
                      }}
                    />
                    <button
                      type="button"
                      className="sp-pass-eye"
                      aria-label={showNewPin ? 'Hide new passcode' : 'Show new passcode'}
                      onClick={() => setShowNewPin((v) => !v)}
                    >
                      <PasswordEyeIcon visible={showNewPin} />
                    </button>
                  </div>
                </div>

                <button type="button" className="sp-chat-send" onClick={() => void saveNewPin()}>
                  Save passcode
                </button>
              </div>
              {pinStatus && (
                <p className="hint" role="status">
                  {pinStatus}
                </p>
              )}

              <div className="sp-msg-actions" style={{ paddingTop: '8px' }}>
                {!confirmReset ? (
                  <button
                    type="button"
                    className="sp-outline-pill"
                    onClick={() => setConfirmReset(true)}
                  >
                    Reset PINs and settings
                  </button>
                ) : (
                  <>
                    <span className="hint">Clear both PIN hashes and local settings?</span>
                    <button
                      type="button"
                      className="sp-chat-send"
                      onClick={resetAllPinsAndSettings}
                    >
                      Confirm reset
                    </button>
                    <button
                      type="button"
                      className="sp-outline-pill"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="sp-settings-card" style={{ marginTop: '12px' }}>
              <p className="card-kicker">ENCRYPTED DEVICE HISTORY (INDEXEDDB)</p>
              <p className="hint" style={{ marginTop: 0 }}>
                {historyUnlocked
                  ? `Encrypted session unlocked on this device only: ${historySnapshot.chatHistory.length} chat messages, ${historySnapshot.notes.length} notes, ${historySnapshot.careProgress.reminders.length} care reminders, ${historySnapshot.referrals.length} referrals. Nothing is sent to any server.`
                  : 'Enter via your Protected PIN from the calendar to encrypt and automatically restore saved chat, notes, care progress, and referrals across Quick Exit and browser refresh.'}
              </p>
              <div className="sp-msg-actions">
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={historySnapshot.approved}
                    onChange={(e) => handleToggleHistoryApproval(e.target.checked)}
                  />
                  <span>Save approved history on this device (AES-GCM encrypted)</span>
                </label>
                <button type="button" className="sp-outline-pill" onClick={handleQuickExit}>
                  Lock &amp; Quick Exit (keep encrypted records)
                </button>
              </div>
            </div>

            <div className="sp-more-grid">
              <button type="button" className="sp-more-card" onClick={() => setView('passport')}>
                <strong>Tell-once passport</strong>
                <span>Create a short referral code or QR card</span>
              </button>
              <button type="button" className="sp-more-card" onClick={() => setView('ussd')}>
                <strong>Phone USSD</strong>
                <span>Try reviewed safety menus without data or a smartphone</span>
              </button>
              <button type="button" className="sp-more-card" onClick={() => setView('vault')}>
                <strong>Private record vault</strong>
                <span>Save encrypted notes on this device</span>
              </button>
              <button type="button" className="sp-more-card" onClick={() => setView('rights')}>
                <strong>Rights &amp; Ethiopia women&apos;s laws</strong>
                <span>Clear guides on legal protections, myths &amp; phone safety</span>
              </button>
              <button type="button" className="sp-more-card" onClick={() => setView('trust')}>
                <strong>Privacy &amp; clear data</strong>
                <span>See what stays on your device or wipe data</span>
              </button>
            </div>

            <UssdRoadmapCard onOpenFullDemo={() => setView('ussd')} />
          </section>
        )}

        {view === 'passport' && (
          <>
            <button type="button" className="back" onClick={() => setView('more')}>
              ← Back
            </button>
            <PassportPage
              initialSummary={passportDraft}
              initialServiceId={passportTargetServiceId}
              initialTimingStatus={timingStatus}
              savedReferrals={historySnapshot.referrals}
              onSaveReferral={handleSaveReferral}
            />
          </>
        )}
        {view === 'rights' && (
          <>
            <button type="button" className="back" onClick={() => setView('more')}>
              ← Back
            </button>
            <RightsPage language={language} onOpenSupport={() => setView('directory')} />
          </>
        )}
        {view === 'vault' && (
          <>
            <button type="button" className="back" onClick={() => setView('more')}>
              ← Back
            </button>
            <VaultPage
              savedNotes={historySnapshot.notes}
              historyUnlocked={historyUnlocked}
              onSaveNoteToHistory={handleSaveNoteToHistory}
            />
          </>
        )}
        {view === 'trust' && (
          <>
            <button type="button" className="back" onClick={() => setView('more')}>
              ← Back
            </button>
            <h1>Privacy &amp; device data</h1>
            <PrivacyNotice />
            <button type="button" className="secondary" onClick={wipeLocalData}>
              Delete local data
            </button>
          </>
        )}
      </div>

      {timingModalOpen && (
        <div className="sp-modal-backdrop" role="presentation">
          <section
            className="sp-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timing-title"
          >
            <h2 id="timing-title">Has 72 hours passed?</h2>
            <p>
              This helps us highlight time-sensitive care first. You stay in control and can skip
              anytime.
            </p>
            <div className="sp-modal-choices">
              <button
                type="button"
                className="sp-modal-primary"
                onClick={() => {
                  updateTimingStatus('within72');
                  setTimingModalOpen(false);
                }}
              >
                No — within 72 hours
              </button>
              <button
                type="button"
                onClick={() => {
                  updateTimingStatus('past72');
                  setTimingModalOpen(false);
                }}
              >
                Yes — more than 72 hours
              </button>
              <button
                type="button"
                className="sp-modal-skip"
                onClick={() => setTimingModalOpen(false)}
              >
                Skip for now
              </button>
            </div>
          </section>
        </div>
      )}

      <Footer view={view} setView={setView} onExit={handleQuickExit} />
    </main>
  );
}
