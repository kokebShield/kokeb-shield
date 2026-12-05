import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProtectedApp from './app/index.js';
import { UssdRoadmapCard } from './app/components/UssdRoadmapCard.js';
import { DirectoryPage } from './app/directory/DirectoryPage.js';
import { PassportPage } from './app/passport/PassportPage.js';
import { RightsPage } from './app/rights/RightsPage.js';
import { clearActiveSessionCode } from './boot.js';
import { DiaryDecoy } from './disguise/DiaryDecoy.js';
import { CycleApp } from './disguise/EthCalendar/CycleApp.js';
import { toEthiopicDate } from './disguise/EthCalendar/ethiopic.js';
import {
  flushSurvivorHistory,
  hasEncryptedHistory,
  isHistorySessionUnlocked,
  lockSurvivorHistorySession,
  unlockSurvivorHistory,
} from './lib/crypto/survivorHistoryStore.js';
import { hashPin, loadDualPinStore } from './lib/pinCrypto.js';
import { CalcRoot } from './main.js';

function createPersistentMockIdb(): { idb: IDBFactory; rawStore: Map<string, unknown> } {
  const rawStore = new Map<string, unknown>();
  const makeReq = <T,>(run: () => T) => {
    const req: Record<string, unknown> = {
      result: undefined as T | undefined,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };
    setTimeout(() => {
      try {
        req.result = run();
        if (typeof req.onupgradeneeded === 'function') {
          (req.onupgradeneeded as () => void)();
        }
        if (typeof req.onsuccess === 'function') {
          (req.onsuccess as () => void)();
        }
      } catch (err) {
        req.error = err;
        if (typeof req.onerror === 'function') {
          (req.onerror as () => void)();
        }
      }
    }, 0);
    return req;
  };

  const idb = {
    open: () => {
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => ({}),
        close: () => undefined,
        transaction: () => ({
          objectStore: () => ({
            get: (k: IDBValidKey) => makeReq(() => rawStore.get(String(k))),
            put: (v: unknown, k: IDBValidKey) =>
              makeReq(() => {
                rawStore.set(String(k), v);
                return k;
              }),
            delete: (k: IDBValidKey) =>
              makeReq(() => {
                rawStore.delete(String(k));
              }),
          }),
        }),
      };
      return makeReq(() => db) as unknown as IDBOpenDBRequest;
    },
    deleteDatabase: () =>
      makeReq(() => {
        rawStore.clear();
      }) as unknown as IDBOpenDBRequest,
    databases: async () => [{ name: 'cycle_local_store', version: 1 }],
  } as unknown as IDBFactory;

  return { idb, rawStore };
}

describe('@safe-path/web', () => {
  afterEach(() => {
    cleanup();
    lockSurvivorHistorySession();
    clearActiveSessionCode();
  });

  it('converts Gregorian dates accurately to the 13-month Ethiopian calendar', () => {
    const eth = toEthiopicDate(new Date(2026, 8, 26)); // September 26, 2026
    expect(eth).toEqual({ year: 2019, month: 1, day: 16 });
  });

  it('rejects sequence/repeated PINs on setup without confirm fields, toggles password eye icon, and opens calendar', async () => {
    localStorage.clear();
    render(<CalcRoot />);
    expect(screen.getByText('Kokeb (ኮከብ)')).toBeTruthy();

    // Eye icon reveals hidden passcode
    const safeInput = screen.getByLabelText('Protected passcode (4–6 digits)') as HTMLInputElement;
    expect(safeInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show protected passcode' }));
    expect(safeInput.type).toBe('text');

    // Reject simple sequence 1234
    fireEvent.change(safeInput, {
      target: { value: '1234' },
    });
    fireEvent.change(screen.getByLabelText('Diary passcode — fake password (4–6 digits)'), {
      target: { value: '7391' },
    });
    fireEvent.click(screen.getByText('Save and open calendar'));
    expect(screen.getByRole('alert').textContent).toMatch(/sequence/i);

    // Valid distinct dual PINs
    fireEvent.change(safeInput, {
      target: { value: '2580' },
    });
    fireEvent.click(screen.getByText('Save and open calendar'));

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Calendar' }).length).toBeGreaterThanOrEqual(1),
    );
    expect(screen.getByText('Period in 8 days')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'EN' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'አማ' })).toBeNull();

    // Verify plaintext PINs are NOT stored
    const store = loadDualPinStore();
    expect(store).not.toBeNull();
    expect(localStorage.getItem('calc_plus_pin')).toBeNull();
  });

  it('routes safe PIN to protected unlock and diary PIN to the harmless Diary page', async () => {
    const store = {
      safe: await hashPin('2580'),
      duress: await hashPin('7391'),
    };
    const onUnlockSafe = vi.fn();
    const onUnlockDecoy = vi.fn();

    render(
      <CycleApp
        initialLanguage="en"
        pinStore={store}
        onUnlockSafe={onUnlockSafe}
        onUnlockDecoy={onUnlockDecoy}
      />,
    );

    // Tap calendar days 2, 5, 8, 10 (10 -> 0) -> Safe PIN
    fireEvent.click(screen.getByRole('button', { name: 'Day 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Day 5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Day 8' }));
    fireEvent.click(screen.getByRole('button', { name: 'Day 10' }));
    await waitFor(() => expect(onUnlockSafe).toHaveBeenCalledTimes(1));

    // Type diary PIN on keyboard -> Decoy Diary
    fireEvent.keyDown(window, { key: '7' });
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: '9' });
    fireEvent.keyDown(window, { key: '1' });
    await waitFor(() => expect(onUnlockDecoy).toHaveBeenCalledTimes(1));
  });

  it('does not silently detect location on mount, supports explicit consent, 8 cards, Support rows, and More settings', async () => {
    localStorage.setItem('cycle_theme', 'light');
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({
        coords: { latitude: 7.05, longitude: 38.48 } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    render(<ProtectedApp />);

    expect(screen.getByRole('heading', { name: 'Has 72 hours passed?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'No — within 72 hours' }));
    expect(screen.getByRole('heading', { name: 'Help Chat' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Call 7711' }).length).toBeGreaterThanOrEqual(1);
    expect(getCurrentPosition).not.toHaveBeenCalled();

    // All 8 survivor-support cards are rendered
    const expectedCards = [
      'How Safe Path works',
      'I need to feel safe',
      'Health and medical care',
      'Know my rights',
      'Find someone to help',
      'Protect my information',
      "My phone isn't safe",
      'Help someone I care about',
    ];
    for (const title of expectedCards) {
      expect(screen.getByRole('button', { name: new RegExp(title) })).toBeTruthy();
    }

    fireEvent.change(screen.getByLabelText('Message AI helper'), {
      target: { value: 'I feel unsafe at home' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, prepare report' }));
    expect(screen.getByText('Prepared Confidential Report')).toBeTruthy();
    expect(getCurrentPosition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Use approximate city \(optional\)/i }));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Hawassa, Ethiopia/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Care (72h)' })[0]!);
    expect(screen.getByRole('heading', { name: 'Care & 72-Hour Guide' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Before you wash' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Support' })[0]!);
    expect(
      screen.getByRole('heading', { name: 'Gandhi Memorial Hospital One-Stop Center' }),
    ).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'More' })[0]!);
    fireEvent.change(screen.getByLabelText('Change protected passcode (4–6 digits)'), {
      target: { value: '4829' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save passcode' }));
    await waitFor(() => expect(screen.getByText('Protected passcode updated.')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Picture mode' })).toBeNull();
  });

  it('shows Partner Portal only on setup and removes it from the disguised calendar page', async () => {
    localStorage.clear();
    const onOrgFromSetup = vi.fn();
    const { unmount } = render(<CalcRoot onOpenOrganization={onOrgFromSetup} />);
    fireEvent.click(screen.getByRole('button', { name: 'Partner Portal' }));
    expect(onOrgFromSetup).toHaveBeenCalledTimes(1);
    unmount();

    const store = {
      safe: await hashPin('2580'),
      duress: await hashPin('7391'),
    };
    render(
      <CycleApp
        initialLanguage="en"
        pinStore={store}
        onUnlockSafe={vi.fn()}
        onUnlockDecoy={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Partner Portal' })).toBeNull();
  });

  it('explains How Safe Path works when clicked and shows translation-pending notice for non-English chat', () => {
    render(<ProtectedApp />);
    fireEvent.click(screen.getByRole('button', { name: 'No — within 72 hours' }));

    fireEvent.click(screen.getByRole('button', { name: /How Safe Path works/i }));
    expect(screen.getAllByText(/Cycle Care/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Evidence Vault/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Tell-once Passport/i).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('App language'), { target: { value: 'am' } });
    expect(screen.getByRole('heading', { name: 'የእገዛ ውይይት' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ውጣ' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Safe Path እንዴት ይሰራል/i }));
    expect(screen.getAllByText(/በተሸፈነ የቀን መቁጠሪያ ገጽ/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'ድጋፍ' })[0]!);
    expect(screen.getByRole('heading', { name: 'የኢትዮጵያ የድጋፍ እና One-Stop ማዕከላት' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('App language'), { target: { value: 'om' } });
    expect(screen.getAllByText(/Translation pending, showing English/).length).toBeGreaterThan(0);
    localStorage.clear();
  });

  it('supports voice input preview/edit/send, graceful text fallback when mic unavailable, and explicit-only TTS', () => {
    localStorage.clear();
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: speakSpy, cancel: cancelSpy, pause: vi.fn(), resume: vi.fn() },
    });
    (window as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      lang = 'en-US';
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    };
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    render(<ProtectedApp />);
    fireEvent.click(screen.getByRole('button', { name: 'No — within 72 hours' }));

    // TTS must never auto-play
    expect(speakSpy).not.toHaveBeenCalled();

    // Mic unavailable shows non-blocking status and text chat still works
    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    expect(screen.getByRole('status').textContent).toMatch(/not supported/i);

    // Explicit TTS trigger plays the welcome message
    fireEvent.click(screen.getByRole('button', { name: /Listen to message welcome/i }));
    expect(speakSpy).toHaveBeenCalledTimes(1);

    // Mock SpeechRecognition for recording -> editable transcript -> send flow
    let triggerResult: ((e: unknown) => void) | null = null;
    (window as unknown as Record<string, unknown>).SpeechRecognition = class {
      lang = 'en-US';
      continuous = false;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        triggerResult = (e: unknown) => this.onresult?.(e);
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    };

    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    expect(triggerResult).not.toBeNull();
    triggerResult!({
      results: [[{ transcript: 'I need medical help' }]],
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Stop recording' })[0]!);

    const preview = screen.getByLabelText(
      'Review and edit your voice transcript before sending:',
    ) as HTMLTextAreaElement;
    expect(preview.value).toBe('I need medical help');
    fireEvent.change(preview, { target: { value: 'I need medical help within 72 hours' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send transcript' }));

    expect(screen.getByText('I need medical help within 72 hours')).toBeTruthy();
  });

  it('persists approved chat, notes, care progress & referrals in encrypted IndexedDB across Quick Exit & reload while blocking Diary PIN', async () => {
    localStorage.clear();
    const { idb, rawStore } = createPersistentMockIdb();
    const onQuickExitOverride = vi.fn();

    // 1. Unlock protected workspace with Safe PIN "2580"
    const firstSession = render(
      <ProtectedApp
        initialPasscode="2580"
        customIdb={idb}
        onQuickExitOverride={onQuickExitOverride}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'No — within 72 hours' }));
    await waitFor(() => expect(isHistorySessionUnlocked()).toBe(true), { timeout: 5000 });

    // Send approved chat message
    fireEvent.change(screen.getByLabelText('Message AI helper'), {
      target: { value: 'Need private Addis health info' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByText('Need private Addis health info')).toBeTruthy());

    // Save care progress reminder
    fireEvent.click(screen.getAllByRole('button', { name: 'Care (72h)' })[0]!);
    fireEvent.change(screen.getByLabelText('Neutral reminder label'), {
      target: { value: 'Clinic PEP check' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add reminder' }));

    // Save encrypted vault note
    fireEvent.click(screen.getAllByRole('button', { name: 'More' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /Private record vault/i }));
    await screen.findByLabelText(/Optional extra passphrase/i);
    fireEvent.change(screen.getByLabelText('Private record'), {
      target: { value: 'Kept confidential doctor note safely.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Encrypt on device/i }));
    await waitFor(() => expect(screen.getByText(/Saved private notes \(1\)/)).toBeTruthy());

    // Prepare report in Help Chat and hand off to Tell-once passport
    fireEvent.click(screen.getAllByRole('button', { name: 'Help Chat' })[0]!);
    fireEvent.change(screen.getByLabelText('Message AI helper'), {
      target: { value: 'Yes, prepare report' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const sendButtons = await screen.findAllByRole('button', {
      name: /Send encrypted report & get code/i,
    });
    fireEvent.click(sendButtons[0]!);
    fireEvent.change(screen.getByLabelText(/Report summary to encrypt for this organization/i), {
      target: { value: 'Need confidential shelter' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Encrypt and send this report/i }));
    await waitFor(() => expect(screen.getByText(/Saved referral codes \(1\)/)).toBeTruthy(), {
      timeout: 5000,
    });

    // Wait for async encrypted IDB write queue and verify ciphertext contains no plaintext strings
    await flushSurvivorHistory();
    await waitFor(() => expect(rawStore.size).toBeGreaterThan(0));
    const decryptedCheck = await unlockSurvivorHistory('2580', idb);
    expect(
      decryptedCheck.snapshot.chatHistory.some((m) =>
        m.text.includes('Need private Addis health info'),
      ),
    ).toBe(true);
    expect(decryptedCheck.snapshot.notes.length).toBe(1);
    expect(
      decryptedCheck.snapshot.careProgress.reminders.some((r) => r.label === 'Clinic PEP check'),
    ).toBe(true);
    expect(decryptedCheck.snapshot.referrals.length).toBe(1);

    const serializedRaw = JSON.stringify(rawStore.get('profile_blob'));
    expect(serializedRaw).not.toContain('Need private Addis health info');
    expect(serializedRaw).not.toContain('Kept confidential doctor note safely.');

    // 2. Quick Exit locks session in memory WITHOUT deleting encrypted IndexedDB
    fireEvent.click(screen.getAllByRole('button', { name: /Exit/i })[0]!);
    expect(onQuickExitOverride).toHaveBeenCalledTimes(1);
    expect(isHistorySessionUnlocked()).toBe(false);
    expect(await hasEncryptedHistory(idb)).toBe(true);
    firstSession.unmount();

    // 3. Diary PIN ("7391") must NEVER decrypt protected history
    await expect(unlockSurvivorHistory('7391', idb)).rejects.toThrow(/Incorrect passcode/i);
    expect(isHistorySessionUnlocked()).toBe(false);

    // 4. Simulate browser reload & re-entry with correct Safe PIN ("2580") -> restores records automatically
    lockSurvivorHistorySession();
    const restoredSession = render(<ProtectedApp initialPasscode="2580" customIdb={idb} />);
    await waitFor(() => expect(screen.getByText('Need private Addis health info')).toBeTruthy(), {
      timeout: 5000,
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Care (72h)' })[0]!);
    expect(screen.getByText(/Clinic PEP check/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'More' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /Private record vault/i }));
    expect(screen.getByText(/Kept confidential doctor note safely\./)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'More' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /Tell-once passport/i }));
    expect(screen.getByText(/Saved referral codes \(1\)/)).toBeTruthy();
    restoredSession.unmount();
  }, 20000);

  it('provides a realistic personal Diary web app that creates, searches, toggles Night/Light mode & saves entries locally', () => {
    localStorage.clear();
    const { unmount } = render(<DiaryDecoy onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'My Diary' })).toBeTruthy();
    const mainEl = screen.getByRole('main', { name: 'Personal diary' });
    expect(mainEl.getAttribute('data-theme')).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(mainEl.getAttribute('data-theme')).toBe('night');

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Study session at library' },
    });
    fireEvent.change(screen.getByLabelText('Your diary note'), {
      target: { value: 'Finished biology chapter and drank macchiato with friends.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(screen.getByText(/Entry saved to your personal diary/i)).toBeTruthy();
    unmount();

    // Reopen diary, switch to Saved entries tab, and confirm entry persisted & is searchable
    render(<DiaryDecoy onBack={vi.fn()} />);
    expect(screen.getByRole('main', { name: 'Personal diary' }).getAttribute('data-theme')).toBe(
      'night',
    );
    expect(screen.getByRole('button', { name: 'Writing dashboard' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Saved entries/i }));
    expect(screen.getByText('Study session at library')).toBeTruthy();
    expect(screen.getAllByText(/^Saved .*:/).length).toBeGreaterThanOrEqual(1);
    fireEvent.change(screen.getByLabelText('Search diary entries'), {
      target: { value: 'macchiato' },
    });
    expect(screen.getByText('Study session at library')).toBeTruthy();
  });

  it('renders SYNTHETIC DEMO DATA and PUBLIC VERIFIED HELPLINE badges offline with zero alert errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    const { unmount } = render(<DirectoryPage language="en" />);
    await waitFor(() => {
      expect(screen.getAllByText('SYNTHETIC DEMO DATA').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('PUBLIC VERIFIED HELPLINE').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    unmount();

    render(
      <PassportPage
        initialSummary="Confidential follow-up request"
        initialServiceId="gandhi-osc"
      />,
    );
    await waitFor(() => {
      expect(screen.getAllByText('SYNTHETIC DEMO DATA').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('steps through the interactive 3-screen USSD & Low-Bandwidth Roadmap preview offline', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    render(<UssdRoadmapCard onOpenFullDemo={vi.fn()} />);

    expect(screen.getByText('Screen 1 of 3')).toBeTruthy();
    expect(screen.getByText('Offline PWA Shell (sw.js)')).toBeTruthy();
    expect(screen.getByText('On-Device NLP & Static JSON Guidance')).toBeTruthy();
    expect(screen.getByText('USSD & SMS Gateway')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /1\. Amharic/i }));
    expect(screen.getByText('Screen 2 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /1\. Nearest One-Stop Center/i }));
    await waitFor(() => {
      expect(screen.getByText('Screen 3 of 3')).toBeTruthy();
      expect(
        screen.getByText(
          /SIMULATED USSD PREVIEW — Requires Ethio telecom \/ Safaricom shortcode partnership for live deployment\./i,
        ),
      ).toBeTruthy();
    });
  });

  it('renders Ethiopia Women Rights content pack across situations, myths, gaps, and languages', () => {
    render(<RightsPage language="en" onOpenSupport={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Rights of Women in Ethiopia' })).toBeTruthy();
    expect(screen.getAllByText(/7711/).length).toBeGreaterThanOrEqual(1);

    // Switch situation to S4 (pregnancy & work)
    fireEvent.click(screen.getByRole('button', { name: /S4:/ }));
    expect(screen.getByText(/Maternity leave/)).toBeTruthy();

    // Switch to Myth vs Fact tab
    fireEvent.click(screen.getByRole('tab', { name: /Myth vs Fact/i }));
    expect(screen.getByText(/both spouses must agree to sell/i)).toBeTruthy();
  });

  it('tracks period flow, symptoms & notes accurately, persists across reload, and manages Log History', async () => {
    localStorage.clear();
    const store = {
      safe: await hashPin('2580'),
      duress: await hashPin('7391'),
    };
    const { unmount } = render(
      <CycleApp
        initialLanguage="en"
        pinStore={store}
        onUnlockSafe={vi.fn()}
        onUnlockDecoy={vi.fn()}
      />,
    );

    // Log today's period with symptoms and note
    fireEvent.click(screen.getByRole('button', { name: 'Log today' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cramps' }));
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'Day 1 cramps noted' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));

    // Calendar displays active Period · Day 1 and renders flow, symptoms, and note
    expect(screen.getByText('Period · Day 1')).toBeTruthy();
    expect(screen.getByText('Cramps')).toBeTruthy();
    expect(screen.getByText('Day 1 cramps noted')).toBeTruthy();
    unmount();

    // Reload Calendar and verify persistence + Insights Recorded Periods & Log History filter
    render(
      <CycleApp
        initialLanguage="en"
        pinStore={store}
        onUnlockSafe={vi.fn()}
        onUnlockDecoy={vi.fn()}
      />,
    );
    expect(screen.getByText('Period · Day 1')).toBeTruthy();
    expect(screen.getByText('Day 1 cramps noted')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]!);
    expect(screen.getByText('Recorded periods')).toBeTruthy();
    expect(screen.getAllByText(/Day 1 cramps noted/).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: 'Period days' }));
    expect(screen.getAllByText(/Flow: Medium/).length).toBeGreaterThanOrEqual(1);
  });

  it('renders mobile-responsive Help Chat layout, sticky composer controls, and mobile bottom navigation', () => {
    const { container } = render(<ProtectedApp />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(container.querySelector('.sp-chat-grid')).toBeTruthy();
    expect(container.querySelector('.sp-chat-card')).toBeTruthy();
    expect(container.querySelector('.sp-chat-top')).toBeTruthy();
    expect(container.querySelector('.sp-welcome-cards')).toBeTruthy();
    expect(container.querySelector('.sp-chat-composer')).toBeTruthy();
    expect(container.querySelector('.sp-speak-btn')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' })).toBeTruthy();
  });
});
