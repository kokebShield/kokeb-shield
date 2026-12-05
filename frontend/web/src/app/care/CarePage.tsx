import type { Language } from '@safe-path/shared';
import { useEffect, useRef, useState } from 'react';
import type { SavedCareProgress, SavedReminder } from '../../lib/crypto/survivorHistoryStore.js';

interface DisguisedReminder {
  id: string;
  date: string;
  label: string;
}

const REMINDERS_KEY = 'cycle_care_reminders_v1';

const DEFAULT_REMINDERS: DisguisedReminder[] = [
  { id: 'rem-1', date: '2026-12-07', label: 'Routine wellness check' },
];

function loadReminders(): DisguisedReminder[] {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (!raw) return DEFAULT_REMINDERS;
    const parsed = JSON.parse(raw) as DisguisedReminder[];
    return Array.isArray(parsed) ? parsed : DEFAULT_REMINDERS;
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export function CarePage({
  language = 'en',
  onTalkToPerson,
  initialCareProgress,
  historyHydratedVersion = 0,
  onCareProgressChange,
}: {
  language?: Language;
  onTalkToPerson: () => void;
  initialCareProgress?: SavedCareProgress;
  historyHydratedVersion?: number;
  onCareProgressChange?: (progress: SavedCareProgress) => void;
}) {
  const isAm = language === 'am';
  const [hoursElapsed, setHoursElapsed] = useState(() => initialCareProgress?.hoursElapsed ?? 12);
  const [washChecklist, setWashChecklist] = useState<number[]>(
    () => initialCareProgress?.washChecklist ?? [],
  );
  const [reminders, setReminders] = useState<DisguisedReminder[]>(() =>
    initialCareProgress?.reminders?.length ? initialCareProgress.reminders : loadReminders(),
  );
  const [newDate, setNewDate] = useState('2026-12-10');
  const [newLabel, setNewLabel] = useState('General health follow-up');
  const lastHydratedVersionRef = useRef(historyHydratedVersion);

  useEffect(() => {
    if (historyHydratedVersion === lastHydratedVersionRef.current) return;
    lastHydratedVersionRef.current = historyHydratedVersion;
    if (!initialCareProgress) return;
    setHoursElapsed(initialCareProgress.hoursElapsed);
    setWashChecklist(initialCareProgress.washChecklist);
    if (initialCareProgress.reminders.length > 0) {
      setReminders(initialCareProgress.reminders as SavedReminder[]);
    }
  }, [historyHydratedVersion, initialCareProgress]);

  const emitProgress = (
    nextHours: number,
    nextChecklist: number[],
    nextReminders: DisguisedReminder[],
  ) => {
    onCareProgressChange?.({
      hoursElapsed: nextHours,
      washChecklist: nextChecklist,
      reminders: nextReminders,
    });
  };

  const hoursRemaining = Math.max(0, 72 - hoursElapsed);
  const percentElapsed = Math.min(100, Math.round((hoursElapsed / 72) * 100));

  const beforeWashItems = isAm
    ? [
        'ምቾትዎ እና ደህንነትዎ ቅድሚያ ይሰጣቸዋል — እያንዳንዱን እርምጃ እርስዎ ይመርጣሉ።',
        'የሆስፒታል ምርመራ ለማድረግ ካሰቡ እና ደህና ከሆነ ከመታጠብ ወይም ልብስ ከመቀየር በፊት ትንሽ ይቆዩ።',
        'ቀድመው ልብስ ከቀየሩ ዕቃዎቹን በንጹህ የወረቀት ከረጢት ውስጥ ማስቀመጥ ለመጠበቅ ይረዳል።',
      ]
    : [
        'Your comfort and safety come first — you choose every step.',
        'If considering a hospital check, pause before washing or changing clothes if safe.',
        'If you already changed, keeping items in a clean paper bag helps preserve them.',
      ];

  const toggleWashItem = (idx: number) => {
    const next = washChecklist.includes(idx)
      ? washChecklist.filter((i) => i !== idx)
      : [...washChecklist, idx];
    setWashChecklist(next);
    emitProgress(hoursElapsed, next, reminders);
  };

  const handleHoursChange = (nextHours: number) => {
    setHoursElapsed(nextHours);
    emitProgress(nextHours, washChecklist, reminders);
  };

  const addReminder = () => {
    if (!newDate || !newLabel.trim()) return;
    const next = [...reminders, { id: `rem-${Date.now()}`, date: newDate, label: newLabel.trim() }];
    setReminders(next);
    emitProgress(hoursElapsed, washChecklist, next);
    try {
      localStorage.setItem(REMINDERS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <section className="sp-chat-grid" aria-label="Care pathway">
      <aside className="sp-chat-aside">
        <span className="sp-chat-privacy">
          {isAm ? 'የ72 ሰዓት የህክምና መመሪያ' : '72-HOUR MEDICAL GUIDE'}
        </span>

        <div className="sp-aside-hero">
          <h2>
            {isAm
              ? hoursRemaining > 0
                ? `${hoursRemaining} ሰዓት ቀርቷል`
                : 'ከ72 ሰዓት በላይ'
              : hoursRemaining > 0
                ? `${hoursRemaining}h left`
                : 'Past 72h'}
          </h2>
          <p>
            {isAm
              ? hoursRemaining > 0
                ? `ያለፈው ጊዜ፦ ${hoursElapsed} ሰዓት። በኢትዮጵያ One-Stop ማዕከላት ነጻ እና ሚስጥራዊ የPEP እና አስቸኳይ ህክምና ይገኛል።`
                : `ያለፈው ጊዜ፦ ${hoursElapsed} ሰዓት። የጤና ምርመራ፣ ምክር እና ደህንነቱ የተጠበቀ ድጋፍ በማንኛውም ጊዜ ይገኛል።`
              : hoursRemaining > 0
                ? `Time elapsed: ${hoursElapsed}h. Confidential PEP and emergency care are free at Ethiopian One-Stop Centers.`
                : `Time elapsed: ${hoursElapsed}h. Health checks, counseling, and safe support are still available anytime.`}
          </p>
          <div className="sp-care-progress" aria-label="72-hour window progress">
            <span style={{ width: `${percentElapsed}%` }} />
          </div>
          <label htmlFor="hours-elapsed" style={{ fontSize: '0.78rem', opacity: 0.9 }}>
            {isAm
              ? `ያለፉትን ሰዓታት ያስተካክሉ (${hoursElapsed} ሰዓት)`
              : `Adjust hours elapsed (${hoursElapsed}h)`}
          </label>
          <input
            id="hours-elapsed"
            type="range"
            min={0}
            max={96}
            value={hoursElapsed}
            onChange={(e) => handleHoursChange(Number(e.target.value))}
          />
          <button type="button" className="sp-aside-hero-btn" onClick={onTalkToPerson}>
            {isAm ? 'One-Stop ማዕከል ፈልግ' : 'Find One-Stop Center'}
          </button>
        </div>

        <div className="sp-aside-card">
          <p className="sp-aside-eyebrow">
            {isAm ? 'ጋንዲ መታሰቢያ ONE-STOP ማዕከል' : 'GANDHI MEMORIAL ONE-STOP'}
          </p>
          <p className="sp-helpline-num" style={{ fontSize: '1.35rem' }}>
            +251 91 972 1145
          </p>
          <p className="sp-aside-desc">
            {isAm
              ? 'በአዲስ አበባ 24/7 ሚስጥራዊ የህክምና እንክብካቤ፣ ምክር እና ድጋፍ።'
              : '24/7 confidential medical care, counseling, and support in Addis Ababa.'}
          </p>
          <a className="sp-aside-call" href="tel:+251919721145">
            {isAm ? 'ወደ One-Stop ማዕከል ደውል' : 'Call One-Stop Center'}
          </a>
        </div>
      </aside>

      <div className="sp-chat-card" style={{ minHeight: 'auto', justifyContent: 'flex-start' }}>
        <div>
          <h1>{isAm ? 'እንክብካቤ እና የ72 ሰዓት መመሪያ' : 'Care & 72-Hour Guide'}</h1>
          <p className="notice" style={{ marginBottom: '18px' }}>
            {isAm
              ? 'በራስዎ ፍጥነት ደረጃ በደረጃ መመሪያ። በማንኛውም One-Stop ማዕከል ያሉ ነርስ ወይም ዶክተር እነዚህን አማራጮች በሚስጥር ሊያብራሩልዎ ይችላሉ።'
              : 'Step-by-step guidance at your own pace. A nurse or doctor at any One-Stop Center can walk through these options privately with you.'}
          </p>
        </div>

        <div className="sp-care-stack">
          <article className="sp-care-block">
            <span className="sp-aside-eyebrow">
              {isAm ? 'ደረጃ 1 · ቀዳሚ ምቾት' : 'STEP 1 · IMMEDIATE COMFORT'}
            </span>
            <h2>{isAm ? 'ከመታጠብዎ በፊት' : 'Before you wash'}</h2>
            <p>
              {isAm
                ? 'አሁን ጠቃሚ የሚመስልዎትን ይምረጡ። ምንም የሚገደድ ነገር የለም።'
                : 'Check off what feels helpful right now. Nothing is required.'}
            </p>
            <ol className="steps" style={{ margin: 0 }}>
              {beforeWashItems.map((item, idx) => (
                <li key={item}>
                  <button
                    type="button"
                    className={`sp-care-step-btn${washChecklist.includes(idx) ? ' done' : ''}`}
                    onClick={() => toggleWashItem(idx)}
                  >
                    <span className="sp-care-step-badge">
                      {washChecklist.includes(idx) ? '✓' : idx + 1}
                    </span>
                    <span>{item}</span>
                  </button>
                </li>
              ))}
            </ol>
          </article>

          <article className="sp-care-block">
            <span className="sp-aside-eyebrow">
              {isAm ? 'ደረጃ 2 · በኢትዮጵያ የህክምና አማራጮች' : 'STEP 2 · MEDICAL OPTIONS IN ETHIOPIA'}
            </span>
            <h2>{isAm ? 'One-Stop ማዕከል ምን ይሰጣል' : 'What a One-Stop Center provides'}</h2>
            <div className="sp-care-two">
              <div className="sp-care-mini">
                <strong>{isAm ? 'በ72 ሰዓት ውስጥ' : 'Within 72 hours'}</strong>
                <p>
                  {isAm
                    ? 'ነጻ የHIV መከላከያ (PEP)፣ የድንገተኛ እርግዝና መከላከያ፣ የጉዳት ህክምና እና ሚስጥራዊ የነርስ እንክብካቤ በአንድ ጣሪያ ስር።'
                    : 'Free HIV prevention (PEP), emergency contraception, treatment for injuries, and private nurse care under one roof.'}
                </p>
              </div>
              <div className="sp-care-mini">
                <strong>{isAm ? 'ከ72 ሰዓት በኋላ' : 'After 72 hours'}</strong>
                <p>
                  {isAm
                    ? 'ሙሉ የጤና ምርመራ፣ የስነ-ልቦና ምክር፣ የደህንነት መጠለያ ሪፈራል (AWSAD / OPRIFS) እና በ7711 ነጻ የህግ ምክር።'
                    : 'Full medical checkups, trauma counseling, safe shelter referrals (AWSAD / OPRIFS), and free legal advice via 7711.'}
                </p>
              </div>
            </div>
          </article>

          <article className="sp-care-block">
            <span className="sp-aside-eyebrow">
              {isAm ? 'ደረጃ 3 · ሚስጥራዊ ክትትል' : 'STEP 3 · QUIET FOLLOW-UP'}
            </span>
            <h2>
              {isAm
                ? 'የጤና መሰል ማስታወሻዎች (በመሳሪያው ላይ ብቻ የሚቀመጡ)'
                : 'Health-style reminders (saved locally)'}
            </h2>
            <p>
              {isAm
                ? 'በጋራ ስልክ ላይ ግላዊነትን ለመጠበቅ መደበኛ የክሊኒክ ቃላትን ይጠቀማል።'
                : 'Uses neutral clinic wording for privacy on a shared phone.'}
            </p>
            <ul className="sp-report-list">
              {reminders.map((r) => (
                <li key={r.id}>
                  <strong>{r.date}:</strong> {r.label}
                </li>
              ))}
            </ul>
            <div className="sp-care-form">
              <input
                aria-label="Reminder date"
                type="date"
                className="sp-care-input"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
              />
              <input
                aria-label="Neutral reminder label"
                type="text"
                className="sp-care-input"
                style={{ flex: 1, minWidth: '180px' }}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
              <button type="button" className="sp-chat-send" onClick={addReminder}>
                {isAm ? 'ማስታወሻ ጨምር' : 'Add reminder'}
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
