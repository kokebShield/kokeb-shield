import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KokebLogo } from '../../components/KokebLogo.js';
import { type DualPinStore, verifyDualPin } from '../../lib/pinCrypto.js';
import './cycle.css';
import {
  addDaysToKey,
  type CalendarMode,
  diffDaysKeys,
  ETHIOPIC_MONTHS_AM,
  ETHIOPIC_MONTHS_EN,
  ethiopianMonthDays,
  fromEthiopicDate,
  FULL_WEEKDAYS_AM,
  FULL_WEEKDAYS_EN,
  GREGORIAN_MONTHS_AM,
  GREGORIAN_MONTHS_EN,
  parseDateKey,
  toDateKey,
  toEthiopicDate,
  toEthiopicNumeral,
  type UiLanguage,
  WEEKDAYS_AM,
  WEEKDAYS_EN,
} from './ethiopic.js';
import {
  analyzeCycles,
  buildSampleState,
  type DayEntry,
  type FlowLevel,
  getDayCycleSummary,
  hasAnyLog,
  isFlowEntry,
  loadTrackerState,
  saveTrackerState,
  type TrackerState,
} from './tracker.js';

type ActiveTab = 'calendar' | 'log' | 'insights';

const FLOW_OPTIONS: Array<{ value: FlowLevel; en: string; am: string }> = [
  { value: 'none', en: 'None', am: 'የለም' },
  { value: 'spotting', en: 'Spotting', am: 'ቀላል ነጠብጣብ' },
  { value: 'light', en: 'Light', am: 'ቀላል' },
  { value: 'medium', en: 'Medium', am: 'መካከለኛ' },
  { value: 'heavy', en: 'Heavy', am: 'ከባድ' },
];

const MOOD_OPTIONS = [
  { id: 'Steady', en: 'Steady', am: 'የተረጋጋ' },
  { id: 'Calm', en: 'Calm', am: 'ሰላማዊ' },
  { id: 'Energized', en: 'Energized', am: 'ንቁ' },
  { id: 'Sensitive', en: 'Sensitive', am: 'ስሜታዊ' },
  { id: 'Tired', en: 'Tired', am: 'ድካም' },
];

const SLEEP_OPTIONS = [
  { id: 'Restful (8h+)', en: 'Restful (8h+)', am: 'ጥሩ እንቅልፍ (8ሰ+)' },
  { id: 'Moderate (6-7h)', en: 'Moderate (6-7h)', am: 'መካከለኛ (6-7ሰ)' },
  { id: 'Short (<6h)', en: 'Short (<6h)', am: 'አጭር (<6ሰ)' },
];

const SYMPTOM_OPTIONS = [
  { id: 'Cramps', en: 'Cramps', am: 'ቁርጠት' },
  { id: 'Headache', en: 'Headache', am: 'ራስ ምታት' },
  { id: 'Bloating', en: 'Bloating', am: 'ሆድ መነፋት' },
  { id: 'Backache', en: 'Backache', am: 'የወገብ ህመም' },
];

const COPY = {
  en: {
    brand: 'Kokeb (ኮከብ)',
    navCalendar: 'Calendar',
    navLog: 'Log',
    navInsights: 'Insights',
    sampleData: 'SAMPLE DATA',
    gregorian: 'Gregorian',
    ethiopian: 'Ethiopian',
    night: 'Night',
    light: 'Light',
    switchToNight: 'Switch to night mode',
    switchToLight: 'Switch to light mode',
    today: 'Today',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    legendPeriod: 'Period (predicted)',
    legendFertile: 'Fertile window',
    legendToday: 'Today',
    dayLabel: 'Day',
    ofCycle: 'of your cycle',
    noCycleYet: 'Log your period to see predictions',
    periodInDays: (days: number) =>
      days === 0 ? 'Period expected today' : `Period in ${days} ${days === 1 ? 'day' : 'days'}`,
    periodActiveTitle: (day: number) => `Period · Day ${day}`,
    periodHistory: 'Recorded periods',
    cycleLengthLabel: (days: number) => `${days}d cycle`,
    flowDaysLabel: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} flow`,
    allLogsTitle: 'Log history',
    filterAllLogs: 'All logs',
    filterPeriodOnly: 'Period days',
    editLogBtn: 'Edit',
    deleteLogBtn: 'Delete',
    dateFieldLabel: 'Log date',
    expectedPrefix: 'Expected',
    averageCycle: 'Average cycle',
    daysUnit: (n: number) => `${n} days`,
    phases: {
      period: 'PERIOD PHASE',
      fertile: 'FERTILE WINDOW',
      ovulation: 'OVULATION DAY',
      follicular: 'FOLLICULAR PHASE',
      luteal: 'LUTEAL PHASE',
      untracked: 'CYCLE STATUS',
    },
    todaysEntry: "TODAY'S ENTRY",
    selectedEntryTitle: 'ENTRY DETAILS',
    moodLabel: 'Mood',
    sleepLabel: 'Sleep',
    flowLabel: 'Flow',
    symptomsLabel: 'Symptoms',
    noteLabel: 'Notes',
    noEntry: 'No entry logged yet.',
    updateEntry: 'Update entry',
    logThisDay: 'Log this day',
    logToday: 'Log today',
    saveEntry: 'Save entry',
    clearDay: 'Clear day',
    savedToast: 'Saved',
    insightsTitle: 'Cycle Insights',
    avgCycleCard: 'Average cycle',
    avgPeriodCard: 'Average period',
    recordedCyclesCard: 'Recorded cycles',
    nextExpectedCard: 'Next expected period',
    recentLogs: 'Recent entries',
    resetSample: 'Load sample data',
    clearAll: 'Clear all logs',
    resetSetup: 'Change passcode or language',
  },
  am: {
    brand: 'ኮከብ (Kokeb)',
    navCalendar: 'ቀን መቁጠሪያ',
    navLog: 'መዝገብ',
    navInsights: 'ግንዛቤዎች',
    sampleData: 'የናሙና መረጃ',
    gregorian: 'ግሪጎሪያን',
    ethiopian: 'ኢትዮጵያዊ',
    night: 'ማታ',
    light: 'ቀን',
    switchToNight: 'ወደ ማታ ገጽታ ቀይር',
    switchToLight: 'ወደ ቀን ገጽታ ቀይር',
    today: 'ዛሬ',
    prevMonth: 'ያለፈው ወር',
    nextMonth: 'የሚቀጥለው ወር',
    legendPeriod: 'የወር አበባ (የተገመተ)',
    legendFertile: 'ለም ቀናት',
    legendToday: 'ዛሬ',
    dayLabel: 'ቀን',
    ofCycle: 'ከዑደትዎ',
    noCycleYet: 'ግምቶችን ለማየት የወር አበባ ቀንዎን ይመዝግቡ',
    periodInDays: (days: number) => (days === 0 ? 'የወር አበባ ዛሬ ይጠበቃል' : `የወር አበባ በ${days} ቀናት ውስጥ`),
    periodActiveTitle: (day: number) => `የወር አበባ · ቀን ${day}`,
    periodHistory: 'የተመዘገቡ የወር አበባ ዑደቶች',
    cycleLengthLabel: (days: number) => `${days} ቀን ዑደት`,
    flowDaysLabel: (days: number) => `${days} ቀን ፍሰት`,
    allLogsTitle: 'የመዝገብ ታሪክ',
    filterAllLogs: 'ሁሉም መዝገቦች',
    filterPeriodOnly: 'የወር አበባ ቀናት ብቻ',
    editLogBtn: 'አስተካክል',
    deleteLogBtn: 'ሰርዝ',
    dateFieldLabel: 'ቀን',
    expectedPrefix: 'የሚጠበቀው',
    averageCycle: 'አማካይ ዑደት',
    daysUnit: (n: number) => `${n} ቀናት`,
    phases: {
      period: 'የወር አበባ',
      fertile: 'ለም ቀናት',
      ovulation: 'እንቁላል መውጫ',
      follicular: 'የመጀመሪያ ዑደት',
      luteal: 'የዑደት ሁለተኛ ክፍል',
      untracked: 'የዑደት ሁኔታ',
    },
    todaysEntry: 'የዛሬ መዝገብ',
    selectedEntryTitle: 'የቀኑ መዝገብ',
    moodLabel: 'ስሜት',
    sleepLabel: 'እንቅልፍ',
    flowLabel: 'ፍሰት',
    symptomsLabel: 'ምልክቶች',
    noteLabel: 'ማስታወሻ',
    noEntry: 'ለዚህ ቀን የተመዘገበ መረጃ የለም።',
    updateEntry: 'መዝገቡን አዘምን',
    logThisDay: 'ይህን ቀን መዝግብ',
    logToday: 'ዛሬን መዝግብ',
    saveEntry: 'አስቀምጥ',
    clearDay: 'ቀኑን አጽዳ',
    savedToast: 'ተቀምጧል',
    insightsTitle: 'የዑደት ግንዛቤዎች',
    avgCycleCard: 'አማካይ ዑደት',
    avgPeriodCard: 'አማካይ የወር አበባ',
    recordedCyclesCard: 'የተመዘገቡ ዑደቶች',
    nextExpectedCard: 'ቀጣይ የሚጠበቀው',
    recentLogs: 'የቅርብ ጊዜ መዝገቦች',
    resetSample: 'የናሙና መረጃ ጫን',
    clearAll: 'ሁሉንም አጽዳ',
    resetSetup: 'የይለፍ ቃል ወይም ቋንቋ ቀይር',
  },
};

export function CycleMark() {
  return <span className="cycle-brand-mark" aria-hidden="true" />;
}

type DayCell = {
  key: string;
  date: Date;
  dayNumber: number; // Primary day number (1..31 or 1..30)
  primaryLabel: string;
  secondaryLabel: string;
};

export function CycleApp({
  initialLanguage,
  pinStore,
  onUnlockSafe,
  onUnlockDecoy,
}: {
  initialLanguage: 'en' | 'am' | 'om' | 'ti';
  pinStore: DualPinStore;
  onUnlockSafe: (pin?: string) => void;
  onUnlockDecoy: () => void;
}) {
  const lang: UiLanguage = initialLanguage === 'am' ? 'am' : 'en';
  const [theme, setTheme] = useState<'light' | 'night'>(() => {
    try {
      return localStorage.getItem('cycle_theme') === 'night' ? 'night' : 'light';
    } catch {
      return 'light';
    }
  });
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('gregorian');
  const [activeTab, setActiveTab] = useState<ActiveTab>('calendar');
  const [tracker, setTracker] = useState<TrackerState>(() => loadTrackerState());

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [selectedKey, setSelectedKey] = useState<string>(todayKey);
  const [gregView, setGregView] = useState<{ year: number; month: number }>({
    year: today.getFullYear(),
    month: today.getMonth(),
  });
  const [ethView, setEthView] = useState<{ year: number; month: number }>(() => {
    const eth = toEthiopicDate(today);
    return { year: eth.year, month: eth.month };
  });

  // Draft for Log page
  const [draftEntry, setDraftEntry] = useState<DayEntry>(
    () => tracker.entries[selectedKey] ?? { flow: 'none', moods: [], symptoms: [] },
  );
  const [saveMessage, setSaveMessage] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'period'>('all');

  // Shared 4-6 digit dual-PIN buffer driven by calendar day clicks (1-9, 10=0) AND keyboard digits
  const pinBufferRef = useRef('');
  const pinTimerRef = useRef<number | undefined>(undefined);
  const checkSeqRef = useRef(0);

  const clearPinBuffer = useCallback(() => {
    pinBufferRef.current = '';
    if (pinTimerRef.current !== undefined) {
      window.clearTimeout(pinTimerRef.current);
      pinTimerRef.current = undefined;
    }
  }, []);

  const pushPasscodeDigit = useCallback(
    (digit: string) => {
      const maxLen = Math.max(pinStore.safe.length, pinStore.duress.length);
      const minLen = Math.min(pinStore.safe.length, pinStore.duress.length);
      const next = (pinBufferRef.current + digit).slice(-maxLen);
      pinBufferRef.current = next;
      if (pinTimerRef.current !== undefined) window.clearTimeout(pinTimerRef.current);
      pinTimerRef.current = window.setTimeout(clearPinBuffer, 5000);
      if (next.length >= minLen) {
        const safeCand =
          next.length >= pinStore.safe.length ? next.slice(-pinStore.safe.length) : 'invalid';
        const duressCand =
          next.length >= pinStore.duress.length ? next.slice(-pinStore.duress.length) : 'invalid';
        const seq = ++checkSeqRef.current;

        void verifyDualPin(safeCand, duressCand, pinStore).then((matched) => {
          if (seq !== checkSeqRef.current) return;
          if (matched === 'safe') {
            clearPinBuffer();
            onUnlockSafe(safeCand);
          } else if (matched === 'duress') {
            clearPinBuffer();
            onUnlockDecoy();
          }
        });
      }
    },
    [clearPinBuffer, onUnlockDecoy, onUnlockSafe, pinStore],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        pushPasscodeDigit(event.key);
        return;
      }
      if (event.key === 'Backspace') {
        pinBufferRef.current = pinBufferRef.current.slice(0, -1);
        return;
      }
      if (event.key === 'Escape') {
        clearPinBuffer();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearPinBuffer();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [clearPinBuffer, pushPasscodeDigit]);

  const copy = COPY[lang];
  const analysis = useMemo(
    () => analyzeCycles(tracker.entries, todayKey),
    [tracker.entries, todayKey],
  );

  const selectedDate = useMemo(() => parseDateKey(selectedKey), [selectedKey]);
  const selectedSummary = useMemo(
    () => getDayCycleSummary(selectedKey, tracker.entries, analysis),
    [selectedKey, tracker.entries, analysis],
  );

  const openLogForKey = (key: string) => {
    setSelectedKey(key);
    const existing = tracker.entries[key];
    setDraftEntry(
      existing
        ? {
            flow: existing.flow ?? 'none',
            moods: [...existing.moods],
            sleep: existing.sleep,
            symptoms: [...existing.symptoms],
            note: existing.note ?? '',
          }
        : { flow: 'none', moods: [], symptoms: [], note: '' },
    );
    setSaveMessage('');
    setActiveTab('log');
  };

  // Clicking a calendar day selects the date AND sends its digit (1..9, 10/20/30 -> 0) to the entry buffer
  const handleCalendarDayClick = (cell: DayCell) => {
    setSelectedKey(cell.key);
    setGregView({ year: cell.date.getFullYear(), month: cell.date.getMonth() });
    const eth = toEthiopicDate(cell.date);
    setEthView({ year: eth.year, month: eth.month });

    const digit = cell.dayNumber % 10 === 0 ? '0' : String(cell.dayNumber % 10);
    pushPasscodeDigit(digit);
  };

  const shiftMonth = (delta: number) => {
    if (calendarMode === 'gregorian') {
      const next = new Date(gregView.year, gregView.month + delta, 1);
      setGregView({ year: next.getFullYear(), month: next.getMonth() });
    } else {
      let month = ethView.month + delta;
      let year = ethView.year;
      while (month > 13) {
        month -= 13;
        year += 1;
      }
      while (month < 1) {
        month += 13;
        year -= 1;
      }
      setEthView({ year, month });
    }
  };

  const switchCalendarMode = (nextMode: CalendarMode) => {
    if (nextMode === calendarMode) return;
    if (nextMode === 'ethiopian') {
      const eth = toEthiopicDate(selectedDate);
      setEthView({ year: eth.year, month: eth.month });
    } else {
      setGregView({ year: selectedDate.getFullYear(), month: selectedDate.getMonth() });
    }
    setCalendarMode(nextMode);
  };

  const { monthHeading, leadingEmpties, cells } = useMemo(() => {
    if (calendarMode === 'gregorian') {
      const totalDays = new Date(gregView.year, gregView.month + 1, 0).getDate();
      const firstWeekday = new Date(gregView.year, gregView.month, 1).getDay();
      const heading = `${lang === 'am' ? GREGORIAN_MONTHS_AM[gregView.month] : GREGORIAN_MONTHS_EN[gregView.month]} ${gregView.year}`;
      const list: DayCell[] = [];
      for (let day = 1; day <= totalDays; day += 1) {
        const d = new Date(gregView.year, gregView.month, day);
        const eth = toEthiopicDate(d);
        list.push({
          key: toDateKey(d),
          date: d,
          dayNumber: day,
          primaryLabel: String(day),
          secondaryLabel: lang === 'am' ? toEthiopicNumeral(eth.day) : String(eth.day),
        });
      }
      return { monthHeading: heading, leadingEmpties: firstWeekday, cells: list };
    }

    const totalDays = ethiopianMonthDays(ethView.year, ethView.month);
    const firstEthDate = fromEthiopicDate({ year: ethView.year, month: ethView.month, day: 1 });
    const firstWeekday = firstEthDate.getDay();
    const heading = `${lang === 'am' ? ETHIOPIC_MONTHS_AM[ethView.month - 1] : ETHIOPIC_MONTHS_EN[ethView.month - 1]} ${ethView.year}`;
    const list: DayCell[] = [];
    for (let day = 1; day <= totalDays; day += 1) {
      const d = fromEthiopicDate({ year: ethView.year, month: ethView.month, day });
      list.push({
        key: toDateKey(d),
        date: d,
        dayNumber: day,
        primaryLabel: lang === 'am' ? toEthiopicNumeral(day) : String(day),
        secondaryLabel: String(d.getDate()),
      });
    }
    return { monthHeading: heading, leadingEmpties: firstWeekday, cells: list };
  }, [calendarMode, ethView, gregView, lang]);

  const handleSaveEntry = () => {
    const nextEntries = { ...tracker.entries };
    if (hasAnyLog(draftEntry)) {
      nextEntries[selectedKey] = {
        flow: draftEntry.flow ?? 'none',
        moods: [...draftEntry.moods],
        sleep: draftEntry.sleep,
        symptoms: [...draftEntry.symptoms],
        note: draftEntry.note?.trim() || undefined,
      };
    } else {
      delete nextEntries[selectedKey];
    }
    const nextState: TrackerState = { entries: nextEntries, isSample: false };
    setTracker(nextState);
    saveTrackerState(nextState);
    setSaveMessage(copy.savedToast);
    setActiveTab('calendar');
  };

  const handleDeleteHistoryKey = (key: string) => {
    const nextEntries = { ...tracker.entries };
    delete nextEntries[key];
    const nextState: TrackerState = { entries: nextEntries, isSample: false };
    setTracker(nextState);
    saveTrackerState(nextState);
    if (key === selectedKey) {
      setDraftEntry({ flow: 'none', moods: [], symptoms: [], note: '' });
    }
  };

  const sortedHistoryKeys = useMemo(
    () =>
      Object.keys(tracker.entries)
        .filter((key) =>
          historyFilter === 'period'
            ? isFlowEntry(tracker.entries[key])
            : hasAnyLog(tracker.entries[key]),
        )
        .sort()
        .reverse(),
    [tracker.entries, historyFilter],
  );

  const handleClearDay = () => {
    const nextEntries = { ...tracker.entries };
    delete nextEntries[selectedKey];
    const nextState: TrackerState = { entries: nextEntries, isSample: false };
    setTracker(nextState);
    saveTrackerState(nextState);
    setDraftEntry({ flow: 'none', moods: [], symptoms: [], note: '' });
    setActiveTab('calendar');
  };

  const toggleTheme = () => {
    const next = theme === 'light' ? 'night' : 'light';
    setTheme(next);
    try {
      localStorage.setItem('cycle_theme', next);
    } catch {
      // Ignore storage errors
    }
  };

  const weekdayIndex = selectedDate.getDay();
  const eyebrowText = `${FULL_WEEKDAYS_EN[weekdayIndex]!.toUpperCase()} · ${FULL_WEEKDAYS_AM[weekdayIndex]}`;
  const mainDateTitle = `${lang === 'am' ? GREGORIAN_MONTHS_AM[selectedDate.getMonth()] : GREGORIAN_MONTHS_EN[selectedDate.getMonth()]} ${selectedDate.getDate()}, ${selectedDate.getFullYear()}`;
  const ethSelected = toEthiopicDate(selectedDate);
  const ethDateSub = `${lang === 'am' ? ETHIOPIC_MONTHS_AM[ethSelected.month - 1] : ETHIOPIC_MONTHS_EN[ethSelected.month - 1]} ${ethSelected.day}, ${ethSelected.year}`;

  const selectedEntry = tracker.entries[selectedKey];
  const weekdays = (lang === 'am' ? WEEKDAYS_AM : WEEKDAYS_EN).map((w) => w.toUpperCase());

  const translateMood = (id: string) => MOOD_OPTIONS.find((m) => m.id === id)?.[lang] ?? id;
  const translateSleep = (id: string) => SLEEP_OPTIONS.find((s) => s.id === id)?.[lang] ?? id;
  const translateSymptom = (id: string) => SYMPTOM_OPTIONS.find((s) => s.id === id)?.[lang] ?? id;
  const translateFlow = (flow: FlowLevel) =>
    FLOW_OPTIONS.find((f) => f.value === flow)?.[lang] ?? flow;

  // Cycle ring SVG math
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const progressRatio = selectedSummary.cycleDay
    ? Math.min(1, selectedSummary.cycleDay / analysis.avgCycleLength)
    : 0;
  const dashOffset = circumference * (1 - progressRatio);

  const expectedDateLabel = useMemo(() => {
    if (!analysis.nextPredictedStart) return '';
    const d = parseDateKey(analysis.nextPredictedStart);
    const m = lang === 'am' ? GREGORIAN_MONTHS_AM[d.getMonth()] : GREGORIAN_MONTHS_EN[d.getMonth()];
    return `${copy.expectedPrefix} ${m} ${d.getDate()}`;
  }, [analysis.nextPredictedStart, copy.expectedPrefix, lang]);

  return (
    <div className="cycle-shell" data-theme={theme} lang={lang}>
      <div className="cycle-layout">
        <aside className="cycle-sidebar">
          <div className="cycle-sidebar-top">
            <div className="cycle-brand">
              <KokebLogo size={26} />
              <span className="cycle-brand-name">{copy.brand}</span>
            </div>

            <nav className="cycle-nav" aria-label="Primary navigation">
              <button
                type="button"
                className={`cycle-nav-item${activeTab === 'calendar' ? ' active' : ''}`}
                aria-current={activeTab === 'calendar' ? 'page' : undefined}
                onClick={() => setActiveTab('calendar')}
              >
                {copy.navCalendar}
              </button>
              <button
                type="button"
                className={`cycle-nav-item${activeTab === 'log' ? ' active' : ''}`}
                aria-current={activeTab === 'log' ? 'page' : undefined}
                onClick={() => openLogForKey(selectedKey)}
              >
                {copy.navLog}
              </button>
              <button
                type="button"
                className={`cycle-nav-item${activeTab === 'insights' ? ' active' : ''}`}
                aria-current={activeTab === 'insights' ? 'page' : undefined}
                onClick={() => setActiveTab('insights')}
              >
                {copy.navInsights}
              </button>
            </nav>
          </div>

          {tracker.isSample && <span className="cycle-sidebar-foot">{copy.sampleData}</span>}
        </aside>

        <main className="cycle-main">
          <header className="cycle-topbar">
            <div>
              <p className="cycle-eyebrow">{eyebrowText}</p>
              <h1 className="cycle-date-heading">{mainDateTitle}</h1>
              <p className="cycle-eth-sub">{ethDateSub}</p>
            </div>

            <div className="cycle-topbar-controls">
              <div className="cycle-pill-group" role="group" aria-label="Calendar system">
                <button
                  type="button"
                  className={`cycle-pill-btn${calendarMode === 'gregorian' ? ' active' : ''}`}
                  aria-pressed={calendarMode === 'gregorian'}
                  onClick={() => switchCalendarMode('gregorian')}
                >
                  {copy.gregorian}
                </button>
                <button
                  type="button"
                  className={`cycle-pill-btn${calendarMode === 'ethiopian' ? ' active' : ''}`}
                  aria-pressed={calendarMode === 'ethiopian'}
                  onClick={() => switchCalendarMode('ethiopian')}
                >
                  {copy.ethiopian}
                </button>
              </div>

              <button
                type="button"
                className="cycle-theme-pill"
                aria-label={theme === 'light' ? copy.switchToNight : copy.switchToLight}
                onClick={toggleTheme}
              >
                {theme === 'light' ? copy.night : copy.light}
              </button>
            </div>
          </header>

          {activeTab === 'calendar' && (
            <div className="cycle-dashboard-grid">
              <section className="cycle-card" aria-label={monthHeading}>
                <div className="cycle-month-bar">
                  <button
                    type="button"
                    className="cycle-month-nav"
                    aria-label={copy.prevMonth}
                    onClick={() => shiftMonth(-1)}
                  >
                    ‹
                  </button>
                  <h2 className="cycle-month-title">{monthHeading}</h2>
                  <button
                    type="button"
                    className="cycle-month-nav"
                    aria-label={copy.nextMonth}
                    onClick={() => shiftMonth(1)}
                  >
                    ›
                  </button>
                </div>

                <div className="cycle-weekdays" aria-hidden="true">
                  {weekdays.map((wd) => (
                    <span key={wd}>{wd}</span>
                  ))}
                </div>

                <div className="cycle-days-grid">
                  {Array.from({ length: leadingEmpties }, (_, idx) => (
                    <span className="cycle-day-empty" key={`empty-${idx}`} />
                  ))}
                  {cells.map((cell) => {
                    const entry = tracker.entries[cell.key];
                    const isPeriod = isFlowEntry(entry);
                    const isPredicted = !isPeriod && analysis.predictedPeriodKeys.has(cell.key);
                    const isFertile = !isPeriod && analysis.fertileKeys.has(cell.key);
                    const isOvulation = analysis.ovulationKeys.has(cell.key);
                    const hasLog = hasAnyLog(entry);
                    const isSelected = cell.key === selectedKey;
                    const isToday = cell.key === todayKey;

                    const classes = [
                      'cycle-day-tile',
                      isPeriod ? 'period' : '',
                      isPredicted ? 'predicted' : '',
                      isFertile ? 'fertile' : '',
                      isOvulation ? 'ovulation' : '',
                      isToday ? 'today' : '',
                      isSelected ? 'selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <button
                        type="button"
                        key={cell.key}
                        className={classes}
                        aria-pressed={isSelected}
                        aria-label={`Day ${cell.dayNumber}`}
                        onClick={() => handleCalendarDayClick(cell)}
                      >
                        <span className="cycle-day-sub" aria-hidden="true">
                          {cell.secondaryLabel}
                        </span>
                        <span className="cycle-day-num">{cell.primaryLabel}</span>
                        {(isToday || hasLog || isOvulation) && (
                          <span className="cycle-day-dot" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="cycle-legend">
                  <span className="cycle-legend-item">
                    <span className="cycle-dot-period" />
                    {copy.legendPeriod}
                  </span>
                  <span className="cycle-legend-item">
                    <span className="cycle-dot-fertile" />
                    {copy.legendFertile}
                  </span>
                  <span className="cycle-legend-item">
                    <span className="cycle-dot-today" />
                    {copy.legendToday}
                  </span>
                </div>
              </section>

              <aside className="cycle-right-col" aria-label="Cycle summary">
                <section className="cycle-card cycle-ring-card">
                  <p className="cycle-eyebrow">{copy.phases[selectedSummary.phase]}</p>

                  <div className="cycle-ring-wrap">
                    <svg className="cycle-ring-svg" viewBox="0 0 140 140" aria-hidden="true">
                      <circle className="cycle-ring-track" cx="70" cy="70" r={radius} />
                      <circle
                        className="cycle-ring-progress"
                        cx="70"
                        cy="70"
                        r={radius}
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                      />
                    </svg>
                    <div className="cycle-ring-center">
                      <span className="cycle-ring-label">{copy.dayLabel}</span>
                      <span className="cycle-ring-num">{selectedSummary.cycleDay ?? '—'}</span>
                      <span className="cycle-ring-label">{copy.ofCycle}</span>
                    </div>
                  </div>

                  <div>
                    <h2 className="cycle-countdown-title">
                      {selectedSummary.phase === 'period' && selectedSummary.cycleDay !== null
                        ? copy.periodActiveTitle(selectedSummary.cycleDay)
                        : selectedSummary.daysUntilNext !== null
                          ? copy.periodInDays(selectedSummary.daysUntilNext)
                          : copy.noCycleYet}
                    </h2>
                    {expectedDateLabel && (
                      <p className="cycle-countdown-sub">{expectedDateLabel}</p>
                    )}
                  </div>

                  <div className="cycle-avg-row">
                    <span>{copy.averageCycle}</span>
                    <strong>{copy.daysUnit(analysis.avgCycleLength)}</strong>
                  </div>
                </section>

                <section className="cycle-card cycle-entry-card">
                  <p className="cycle-eyebrow">
                    {selectedKey === todayKey ? copy.todaysEntry : copy.selectedEntryTitle}
                  </p>

                  {hasAnyLog(selectedEntry) ? (
                    <>
                      {isFlowEntry(selectedEntry) && selectedEntry?.flow && (
                        <div className="cycle-entry-group">
                          <span className="cycle-entry-label">{copy.flowLabel}</span>
                          <div className="cycle-chips-wrap">
                            <span className="cycle-chip-tag">
                              {translateFlow(selectedEntry.flow)}
                            </span>
                          </div>
                        </div>
                      )}
                      {selectedEntry && selectedEntry.moods.length > 0 && (
                        <div className="cycle-entry-group">
                          <span className="cycle-entry-label">{copy.moodLabel}</span>
                          <div className="cycle-chips-wrap">
                            {selectedEntry.moods.map((m) => (
                              <span key={m} className="cycle-chip-tag">
                                {translateMood(m)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedEntry?.sleep && (
                        <div className="cycle-entry-group">
                          <span className="cycle-entry-label">{copy.sleepLabel}</span>
                          <div className="cycle-chips-wrap">
                            <span className="cycle-chip-tag">
                              {translateSleep(selectedEntry.sleep)}
                            </span>
                          </div>
                        </div>
                      )}
                      {selectedEntry && selectedEntry.symptoms.length > 0 && (
                        <div className="cycle-entry-group">
                          <span className="cycle-entry-label">{copy.symptomsLabel}</span>
                          <div className="cycle-chips-wrap">
                            {selectedEntry.symptoms.map((s) => (
                              <span key={s} className="cycle-chip-tag">
                                {translateSymptom(s)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedEntry?.note && (
                        <div className="cycle-entry-group">
                          <span className="cycle-entry-label">{copy.noteLabel}</span>
                          <p className="cycle-eth-sub" style={{ margin: 0 }}>
                            {selectedEntry.note}
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="cycle-eth-sub">{copy.noEntry}</p>
                  )}

                  <button
                    type="button"
                    className="cycle-btn-outline"
                    onClick={() => openLogForKey(selectedKey)}
                  >
                    {hasAnyLog(selectedEntry) ? copy.updateEntry : copy.logThisDay}
                  </button>
                  <button
                    type="button"
                    className="cycle-btn-primary"
                    onClick={() => openLogForKey(todayKey)}
                  >
                    {copy.logToday}
                  </button>
                  {saveMessage && (
                    <p className="cycle-eth-sub" role="status">
                      {saveMessage}
                    </p>
                  )}
                </section>
              </aside>
            </div>
          )}

          {activeTab === 'log' && (
            <section className="cycle-subpage" aria-label={copy.navLog}>
              <div
                className="cycle-actions-row"
                style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}
              >
                <div className="cycle-pill-group">
                  <button
                    type="button"
                    className="cycle-pill-btn"
                    onClick={() => openLogForKey(addDaysToKey(selectedKey, -1))}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="cycle-pill-btn"
                    onClick={() => openLogForKey(todayKey)}
                  >
                    {copy.today}
                  </button>
                  <button
                    type="button"
                    className="cycle-pill-btn"
                    onClick={() => openLogForKey(addDaysToKey(selectedKey, 1))}
                  >
                    ›
                  </button>
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.86rem',
                  }}
                >
                  <span>{copy.dateFieldLabel}</span>
                  <input
                    type="date"
                    aria-label={copy.dateFieldLabel}
                    value={selectedKey}
                    onChange={(e) => {
                      if (e.target.value) openLogForKey(e.target.value);
                    }}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--c-border)',
                      background: 'var(--c-input-bg)',
                      color: 'var(--c-text)',
                    }}
                  />
                </label>
              </div>

              <div className="cycle-card cycle-entry-card">
                <p className="cycle-eyebrow">{copy.flowLabel}</p>
                <div className="cycle-chips-wrap">
                  {FLOW_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`cycle-choice-chip${
                        (draftEntry.flow ?? 'none') === opt.value
                          ? opt.value === 'none'
                            ? ' active'
                            : ' flow-active'
                          : ''
                      }`}
                      onClick={() => setDraftEntry((cur) => ({ ...cur, flow: opt.value }))}
                    >
                      {opt[lang]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cycle-card cycle-entry-card">
                <p className="cycle-eyebrow">{copy.moodLabel}</p>
                <div className="cycle-chips-wrap">
                  {MOOD_OPTIONS.map((opt) => {
                    const selected = draftEntry.moods.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`cycle-choice-chip${selected ? ' active' : ''}`}
                        onClick={() =>
                          setDraftEntry((cur) => ({
                            ...cur,
                            moods: selected
                              ? cur.moods.filter((m) => m !== opt.id)
                              : [...cur.moods, opt.id],
                          }))
                        }
                      >
                        {opt[lang]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cycle-card cycle-entry-card">
                <p className="cycle-eyebrow">{copy.sleepLabel}</p>
                <div className="cycle-chips-wrap">
                  {SLEEP_OPTIONS.map((opt) => {
                    const selected = draftEntry.sleep === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`cycle-choice-chip${selected ? ' active' : ''}`}
                        onClick={() =>
                          setDraftEntry((cur) => ({
                            ...cur,
                            sleep: selected ? undefined : opt.id,
                          }))
                        }
                      >
                        {opt[lang]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cycle-card cycle-entry-card">
                <p className="cycle-eyebrow">{copy.symptomsLabel}</p>
                <div className="cycle-chips-wrap">
                  {SYMPTOM_OPTIONS.map((opt) => {
                    const selected = draftEntry.symptoms.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`cycle-choice-chip${selected ? ' active' : ''}`}
                        onClick={() =>
                          setDraftEntry((cur) => ({
                            ...cur,
                            symptoms: selected
                              ? cur.symptoms.filter((s) => s !== opt.id)
                              : [...cur.symptoms, opt.id],
                          }))
                        }
                      >
                        {opt[lang]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cycle-card cycle-entry-card">
                <label htmlFor="cycle-note" className="cycle-eyebrow">
                  {copy.noteLabel}
                </label>
                <textarea
                  id="cycle-note"
                  className="cycle-textarea"
                  value={draftEntry.note ?? ''}
                  onChange={(e) => setDraftEntry((cur) => ({ ...cur, note: e.target.value }))}
                />
              </div>

              <div className="cycle-actions-row">
                <button type="button" className="cycle-btn-outline" onClick={handleClearDay}>
                  {copy.clearDay}
                </button>
                <button type="button" className="cycle-btn-primary" onClick={handleSaveEntry}>
                  {copy.saveEntry}
                </button>
              </div>

              <div className="cycle-card cycle-entry-card" aria-label={copy.allLogsTitle}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <p className="cycle-eyebrow" style={{ margin: 0 }}>
                    {copy.allLogsTitle} ({sortedHistoryKeys.length})
                  </p>
                  <div className="cycle-pill-group">
                    <button
                      type="button"
                      className={`cycle-pill-btn${historyFilter === 'all' ? ' active' : ''}`}
                      onClick={() => setHistoryFilter('all')}
                    >
                      {copy.filterAllLogs}
                    </button>
                    <button
                      type="button"
                      className={`cycle-pill-btn${historyFilter === 'period' ? ' active' : ''}`}
                      onClick={() => setHistoryFilter('period')}
                    >
                      {copy.filterPeriodOnly}
                    </button>
                  </div>
                </div>
                {sortedHistoryKeys.length === 0 ? (
                  <p className="cycle-eth-sub">{copy.noEntry}</p>
                ) : (
                  <div className="cycle-entry-group" style={{ gap: '8px' }}>
                    {sortedHistoryKeys.map((key) => {
                      const entry = tracker.entries[key]!;
                      const parts: string[] = [];
                      if (isFlowEntry(entry) && entry.flow)
                        parts.push(`${copy.flowLabel}: ${translateFlow(entry.flow)}`);
                      if (entry.moods.length > 0)
                        parts.push(entry.moods.map(translateMood).join(', '));
                      if (entry.sleep) parts.push(translateSleep(entry.sleep));
                      if (entry.symptoms.length > 0)
                        parts.push(entry.symptoms.map(translateSymptom).join(', '));
                      if (entry.note) parts.push(`"${entry.note}"`);
                      return (
                        <div
                          key={key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                            paddingTop: '8px',
                            borderTop: '1px solid var(--c-border)',
                          }}
                        >
                          <span className="cycle-eth-sub" style={{ margin: 0 }}>
                            <strong>{key}:</strong> {parts.join(' · ') || copy.noEntry}
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              style={{
                                padding: '4px 10px',
                                minHeight: '30px',
                                fontSize: '0.78rem',
                              }}
                              onClick={() => openLogForKey(key)}
                            >
                              {copy.editLogBtn}
                            </button>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              style={{
                                padding: '4px 10px',
                                minHeight: '30px',
                                fontSize: '0.78rem',
                              }}
                              onClick={() => handleDeleteHistoryKey(key)}
                            >
                              {copy.deleteLogBtn}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'insights' && (
            <section className="cycle-subpage" aria-label={copy.insightsTitle}>
              <div className="cycle-insights-grid">
                <div className="cycle-card">
                  <p className="cycle-eyebrow">{copy.avgCycleCard}</p>
                  <p className="cycle-stat-num">{analysis.avgCycleLength}d</p>
                </div>
                <div className="cycle-card">
                  <p className="cycle-eyebrow">{copy.avgPeriodCard}</p>
                  <p className="cycle-stat-num">{analysis.avgPeriodLength}d</p>
                </div>
                <div className="cycle-card">
                  <p className="cycle-eyebrow">{copy.recordedCyclesCard}</p>
                  <p className="cycle-stat-num">{analysis.cycles.length}</p>
                </div>
              </div>

              <div className="cycle-card cycle-entry-card">
                <p className="cycle-eyebrow">{copy.nextExpectedCard}</p>
                <p className="cycle-countdown-title">
                  {analysis.nextPredictedStart
                    ? `${analysis.nextPredictedStart} (${copy.periodInDays(
                        Math.max(0, diffDaysKeys(todayKey, analysis.nextPredictedStart)),
                      )})`
                    : copy.noCycleYet}
                </p>
              </div>

              <div className="cycle-card cycle-entry-card">
                <p className="cycle-eyebrow">{copy.periodHistory}</p>
                {analysis.cycles.length === 0 ? (
                  <p className="cycle-eth-sub">{copy.noCycleYet}</p>
                ) : (
                  <div className="cycle-entry-group" style={{ gap: '8px' }}>
                    {[...analysis.cycles].reverse().map((cycle, idx, list) => {
                      const prevStart = list[idx + 1]?.start;
                      const cycleLen = prevStart ? diffDaysKeys(prevStart, cycle.start) : null;
                      return (
                        <div
                          key={cycle.start}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                            paddingTop: idx > 0 ? '8px' : '0',
                            borderTop: idx > 0 ? '1px solid var(--c-border)' : '0',
                          }}
                        >
                          <span className="cycle-eth-sub" style={{ margin: 0 }}>
                            <strong>
                              {cycle.start}
                              {cycle.end !== cycle.start ? ` → ${cycle.end}` : ''}
                            </strong>{' '}
                            · {copy.flowDaysLabel(cycle.lengthDays)}
                            {cycleLen !== null ? ` · ${copy.cycleLengthLabel(cycleLen)}` : ''}
                          </span>
                          <button
                            type="button"
                            className="cycle-btn-outline"
                            style={{ padding: '4px 10px', minHeight: '30px', fontSize: '0.78rem' }}
                            onClick={() => openLogForKey(cycle.start)}
                          >
                            {copy.editLogBtn}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="cycle-card cycle-entry-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <p className="cycle-eyebrow" style={{ margin: 0 }}>
                    {copy.recentLogs} ({sortedHistoryKeys.length})
                  </p>
                  <div className="cycle-pill-group">
                    <button
                      type="button"
                      className={`cycle-pill-btn${historyFilter === 'all' ? ' active' : ''}`}
                      onClick={() => setHistoryFilter('all')}
                    >
                      {copy.filterAllLogs}
                    </button>
                    <button
                      type="button"
                      className={`cycle-pill-btn${historyFilter === 'period' ? ' active' : ''}`}
                      onClick={() => setHistoryFilter('period')}
                    >
                      {copy.filterPeriodOnly}
                    </button>
                  </div>
                </div>
                <div className="cycle-entry-group" style={{ gap: '8px' }}>
                  {sortedHistoryKeys.length === 0 ? (
                    <p className="cycle-eth-sub">{copy.noEntry}</p>
                  ) : (
                    sortedHistoryKeys.map((key) => {
                      const entry = tracker.entries[key]!;
                      const parts: string[] = [];
                      if (isFlowEntry(entry) && entry.flow)
                        parts.push(`${copy.flowLabel}: ${translateFlow(entry.flow)}`);
                      if (entry.moods.length > 0)
                        parts.push(entry.moods.map(translateMood).join(', '));
                      if (entry.sleep) parts.push(translateSleep(entry.sleep));
                      if (entry.symptoms.length > 0)
                        parts.push(entry.symptoms.map(translateSymptom).join(', '));
                      if (entry.note) parts.push(`"${entry.note}"`);
                      return (
                        <div
                          key={key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            flexWrap: 'wrap',
                            paddingTop: '8px',
                            borderTop: '1px solid var(--c-border)',
                          }}
                        >
                          <span className="cycle-eth-sub" style={{ margin: 0 }}>
                            <strong>{key}:</strong> {parts.join(' · ') || copy.noEntry}
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              style={{
                                padding: '4px 10px',
                                minHeight: '30px',
                                fontSize: '0.78rem',
                              }}
                              onClick={() => openLogForKey(key)}
                            >
                              {copy.editLogBtn}
                            </button>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              style={{
                                padding: '4px 10px',
                                minHeight: '30px',
                                fontSize: '0.78rem',
                              }}
                              onClick={() => handleDeleteHistoryKey(key)}
                            >
                              {copy.deleteLogBtn}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="cycle-actions-row">
                  <button
                    type="button"
                    className="cycle-btn-outline"
                    onClick={() => {
                      const sample = buildSampleState(today);
                      setTracker(sample);
                      saveTrackerState(sample);
                    }}
                  >
                    {copy.resetSample}
                  </button>
                  <button
                    type="button"
                    className="cycle-btn-outline"
                    onClick={() => {
                      const empty: TrackerState = { entries: {}, isSample: false };
                      setTracker(empty);
                      saveTrackerState(empty);
                    }}
                  >
                    {copy.clearAll}
                  </button>
                </div>
              </div>
            </section>
          )}
          <footer className="cycle-site-footer">
            <div className="cycle-site-footer-main">
              <div>
                <strong>Kokeb (ኮከብ)</strong>
                <span> A calm space for everyday care.</span>
              </div>
              <span className="cycle-site-footer-note">Your entries stay on this device.</span>
            </div>
            <nav className="cycle-site-footer-links" aria-label="Footer navigation">
              <button type="button" onClick={() => setActiveTab('calendar')}>
                {copy.navCalendar}
              </button>
              <button type="button" onClick={() => openLogForKey(selectedKey)}>
                {copy.navLog}
              </button>
              <button type="button" onClick={() => setActiveTab('insights')}>
                {copy.navInsights}
              </button>
            </nav>
            <div className="cycle-site-footer-bottom">
              <span>© {new Date().getFullYear()} Kokeb</span>
              <span>Private by design</span>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
