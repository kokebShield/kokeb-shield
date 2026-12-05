import { StrictMode, useState } from 'react';
import {
  clearActiveSessionCode,
  getAppRoot,
  loadOrganizationModule,
  loadSecondaryModule,
} from './boot.js';
import { KokebLogo, PasswordEyeIcon } from './components/KokebLogo.js';
import { DiaryDecoy } from './disguise/DiaryDecoy.js';
import { CycleApp } from './disguise/EthCalendar/CycleApp.js';
import './disguise/EthCalendar/cycle.css';
import './index.css';
import {
  type DualPinStore,
  hashPin,
  loadDualPinStore,
  saveDualPinStore,
  validatePinFormat,
} from './lib/pinCrypto.js';

const CONFIGURED_KEY = 'cycle_configured';
const LANG_KEY = 'cycle_lang';
const LEGACY_LANG_KEY = 'calc_plus_lang';
type CalcLang = 'en' | 'am' | 'om' | 'ti';

function getStoredLanguage(): CalcLang {
  try {
    const value = localStorage.getItem(LANG_KEY) ?? localStorage.getItem(LEGACY_LANG_KEY);
    return value === 'am' || value === 'om' || value === 'ti' ? value : 'en';
  } catch {
    return 'en';
  }
}

function getStoredTheme(): 'light' | 'night' {
  try {
    return localStorage.getItem('cycle_theme') === 'night' ? 'night' : 'light';
  } catch {
    return 'light';
  }
}

const LANG_OPTIONS: Array<{ code: CalcLang; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'am', label: 'አማርኛ (Amharic)' },
  { code: 'om', label: 'Afaan Oromoo' },
  { code: 'ti', label: 'ትግርኛ (Tigrinya)' },
];

export function CalcRoot({ onOpenOrganization }: { onOpenOrganization?: () => void }) {
  const [pinStore, setPinStore] = useState<DualPinStore | null>(() => loadDualPinStore());
  const [configured, setConfigured] = useState(() => {
    try {
      return localStorage.getItem(CONFIGURED_KEY) === '1' && loadDualPinStore() !== null;
    } catch {
      return false;
    }
  });
  const [decoyOpen, setDecoyOpen] = useState(false);

  const [setupLang, setSetupLang] = useState<CalcLang>('en');
  const [safePin, setSafePin] = useState('');
  const [showSafePin, setShowSafePin] = useState(false);
  const [diaryPin, setDiaryPin] = useState('');
  const [showDiaryPin, setShowDiaryPin] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [saving, setSaving] = useState(false);

  const completeSetup = async () => {
    const safeErr = validatePinFormat(safePin);
    if (safeErr) {
      setSetupError(`Protected passcode: ${safeErr}`);
      return;
    }
    const diaryErr = validatePinFormat(diaryPin);
    if (diaryErr) {
      setSetupError(`Diary passcode: ${diaryErr}`);
      return;
    }
    if (safePin === diaryPin) {
      setSetupError('Protected passcode and Diary passcode must be different.');
      return;
    }

    setSaving(true);
    try {
      const [safeRec, duressRec] = await Promise.all([hashPin(safePin), hashPin(diaryPin)]);
      const nextStore: DualPinStore = { safe: safeRec, duress: duressRec };
      saveDualPinStore(nextStore);
      localStorage.setItem(LANG_KEY, setupLang);
      localStorage.removeItem(LEGACY_LANG_KEY);
      localStorage.setItem(CONFIGURED_KEY, '1');
      setPinStore(nextStore);
      setSetupError('');
      setConfigured(true);
    } catch {
      setSetupError('Could not save passcodes. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const openProtected = (enteredPin?: string) => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    void loadSecondaryModule(enteredPin);
  };

  const openDecoy = () => {
    clearActiveSessionCode();
    setDecoyOpen(true);
  };

  const handleOpenOrganization = () => {
    if (onOpenOrganization) {
      onOpenOrganization();
      return;
    }
    void loadOrganizationModule(renderCalendarRoot);
  };

  if (!configured || !pinStore) {
    const am = setupLang === 'am';
    return (
      <main className="cycle-setup-shell" data-theme={getStoredTheme()} aria-label="Calendar setup">
        <div className="cycle-setup-box">
          <div className="cycle-setup-header">
            <div className="cycle-brand" style={{ padding: 0 }}>
              <KokebLogo size={42} />
              <h1 className="cycle-brand-name" style={{ fontSize: '1.65rem' }}>
                {am ? 'ኮከብ (Kokeb)' : 'Kokeb (ኮከብ)'}
              </h1>
            </div>
            <button type="button" className="cycle-org-entry-btn" onClick={handleOpenOrganization}>
              Partner Portal
            </button>
          </div>
          <p className="cycle-eth-sub">
            {am
              ? 'ቋንቋዎን፣ ዋና የይለፍ ቃልዎን እና የማስታወሻ (Fake) የይለፍ ቃልዎን ያዘጋጁ።'
              : 'Choose your language, protected passcode, and a fake diary passcode.'}
          </p>
          <div className="cycle-setup-card">
            <label htmlFor="setup-lang">{am ? 'ቋንቋ' : 'Language'}</label>
            <select
              id="setup-lang"
              value={setupLang}
              onChange={(event) => setSetupLang(event.target.value as CalcLang)}
            >
              {LANG_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>

            <label htmlFor="setup-safe-pin">
              {am ? 'ዋና የይለፍ ቃል (4–6 አሃዝ)' : 'Protected passcode (4–6 digits)'}
            </label>
            <div className="cycle-pass-wrap">
              <input
                id="setup-safe-pin"
                type={showSafePin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 2580"
                value={safePin}
                onChange={(event) => setSafePin(event.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button
                type="button"
                className="cycle-pass-eye"
                aria-label={showSafePin ? 'Hide protected passcode' : 'Show protected passcode'}
                onClick={() => setShowSafePin((v) => !v)}
              >
                <PasswordEyeIcon visible={showSafePin} />
              </button>
            </div>
            <p className="cycle-setup-hint">
              {am
                ? 'እንዴት ይሰራል፦ ከተዘጋጀ በኋላ የተደበቀውን የድጋፍ ቦታ ለመክፈት በቀን መቁጠሪያው ላይ ቀናትን 1–9 (ቀን 10 = 0) ይንኩ ወይም ቁጥሮቹን በኪቦርድ ይጻፉ።'
                : 'How to unlock: tap calendar day numbers 1–9 (day 10 = 0) or type these digits on your keyboard to open the private support space.'}
            </p>

            <label htmlFor="setup-diary-pin">
              {am
                ? 'የማስታወሻ (Fake) የይለፍ ቃል (4–6 አሃዝ)'
                : 'Diary passcode — fake password (4–6 digits)'}
            </label>
            <div className="cycle-pass-wrap">
              <input
                id="setup-diary-pin"
                type={showDiaryPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 7391"
                value={diaryPin}
                onChange={(event) => setDiaryPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button
                type="button"
                className="cycle-pass-eye"
                aria-label={showDiaryPin ? 'Hide diary passcode' : 'Show diary passcode'}
                onClick={() => setShowDiaryPin((v) => !v)}
              >
                <PasswordEyeIcon visible={showDiaryPin} />
              </button>
            </div>
            <p className="cycle-setup-hint">
              {am
                ? 'የይለፍ ቃሉን እንዲከፍቱ ከተገደዱ ይህ ኮድ ንጹህ የግል ማስታወሻ ገጽ ይከፍታል።'
                : 'Fake password: opens a harmless personal diary if you are ever forced to unlock the app.'}
            </p>

            <p className="cycle-setup-hint">
              {am
                ? 'በቀን መቁጠሪያው ላይ ቀናትን 1–9 (10 ለ0) በመንካት ወይም በኪቦርድ በመጻፍ መክፈት ይችላሉ።'
                : 'Tip: tap calendar days 1–9 (day 10 = 0) or type your passcode on the keyboard. Diary passcode opens a harmless diary page.'}
            </p>
            <p className="cycle-setup-hint">
              {am
                ? 'ማሳሰቢያ፦ ይህ የመጀመሪያ ማዋቀሪያ ገጽ ከተቀመጠ በኋላ ዳግም አይመጣም። የይለፍ ቃልዎን መቀየር ከፈለጉ በተጠበቀው ቦታ ውስጥ ያለውን "ተጨማሪ / ቅንብሮች" (Settings) ይጠቀሙ።'
                : 'Note: This setup page appears only once and will never show again after saving. If you ever want to change your passcode later, use Settings (More tools) inside the protected space.'}
            </p>
            {setupError && (
              <p className="cycle-error" role="alert">
                {setupError}
              </p>
            )}
            <button
              type="button"
              className="cycle-btn-primary"
              disabled={saving}
              onClick={() => void completeSetup()}
            >
              {saving ? 'Saving…' : am ? 'አስቀምጥ እና ቀን መቁጠሪያውን ክፈት' : 'Save and open calendar'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (decoyOpen) {
    return <DiaryDecoy onBack={() => setDecoyOpen(false)} />;
  }

  return (
    <CycleApp
      initialLanguage={getStoredLanguage()}
      pinStore={pinStore}
      onUnlockSafe={openProtected}
      onUnlockDecoy={openDecoy}
    />
  );
}

function renderCalendarRoot() {
  const rootEl = document.getElementById('root');
  if (rootEl) {
    getAppRoot(rootEl).render(
      <StrictMode>
        <CalcRoot onOpenOrganization={() => void loadOrganizationModule(renderCalendarRoot)} />
      </StrictMode>,
    );
  }
}

renderCalendarRoot();

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
