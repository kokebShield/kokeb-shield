import { useState } from 'react';
import { createApiClient } from '../../lib/api.js';

type ScreenStep = 1 | 2 | 3;

const LANG_CHOICES = [
  { key: '1', label: '1. Amharic (አማርኛ)', code: 'am' as const, short: 'am' },
  { key: '2', label: '2. Afaan Oromoo', code: 'om' as const, short: 'om' },
  { key: '3', label: '3. Tigrinya (ትግርኛ)', code: 'ti' as const, short: 'ti' },
  { key: '4', label: '4. English', code: 'en' as const, short: 'en' },
];

const TOPIC_CHOICES = [
  { key: '1', label: '1. Nearest One-Stop Center', ussdInput: '1' },
  { key: '2', label: '2. 72-Hour Medical Info', ussdInput: '2' },
  { key: '3', label: '3. Call 7711 Info', ussdInput: '3' },
];

const TOPIC_RESPONSES: Record<string, Record<string, string>> = {
  en: {
    '1': 'Nearest One-Stop Center: Gandhi Memorial Hospital (Kirkos, Addis Ababa) — 24/7 confidential medical & counseling desk. Toll-free support: 7711.',
    '2': '72-Hour Medical Care: Free HIV prevention (PEP) & emergency care work best within 72 hours at public hospital One-Stop Centers. Helpline: 7711.',
    '3': 'National Helpline: Call 7711 (toll-free EWLA support) or Police 991 in urgent danger. You choose what to share.',
  },
  am: {
    '1': 'በቅርብ ያለ የአንድ መስኮት ማዕከል፦ ጋንዲ መታሰቢያ ሆስፒታል (አዲስ አበባ) — የ24 ሰዓት ሚስጥራዊ ህክምና። ነጻ መስመር፦ 7711።',
    '2': 'የ72 ሰዓት ህክምና፦ ነጻ የHIV መከላከያ (PEP) በ72 ሰዓት ውስጥ በOne-Stop ማዕከላት ይሰጣል። መስመር፦ 7711።',
    '3': 'ብሔራዊ መስመር፦ 7711 (ነጻ EWLA እርዳታ) ወይም ፖሊስ 991 ይደውሉ።',
  },
  om: {
    '1': 'Wiirtuu dhiyoo: Hospitaala Yaadannoo Gaandii (Finfinnee) — tajaajila yaalaa fi gorsaa 24/7. Bilisa: 7711.',
    '2': 'Yaala sa’aatii 72: Ittisni HIV (PEP) sa’aatii 72 keessatti kaffaltii malee ni kennama. Bilisa: 7711.',
    '3': 'Lakkoofsa bilbilaa biyyaalessaa: 7711 (bilisa) ykn Poolisii 991 bilbilaa.',
  },
  ti: {
    '1': 'ቀረባ ማእከል ሓደ-መዕለቢ፦ ሆስፒታል መዘከርታ ጋንዲ (ኣዲስ ኣበባ) — ሚስጥራዊ 24/7 ሓገዝ። ነጻ መስመር፦ 7711።',
    '2': 'ናይ 72 ሰዓት ሕክምና፦ ነጻ HIV መከላከሊ (PEP) ኣብ 72 ሰዓት ውሽጢ ኣብ ሆስፒታላት ይርከብ። መስመር፦ 7711።',
    '3': 'ሃገራዊ ስልኪ መስመር፦ 7711 (ነጻ EWLA) ወይ ፖሊስ 991 ደውሉ።',
  },
};

export function UssdRoadmapCard({ onOpenFullDemo }: { onOpenFullDemo?: () => void }) {
  const [step, setStep] = useState<ScreenStep>(1);
  const [selectedLang, setSelectedLang] = useState<'am' | 'om' | 'ti' | 'en'>('en');
  const [screenText, setScreenText] = useState(
    '1. Amharic (አማርኛ)\n2. Afaan Oromoo\n3. Tigrinya\n4. English',
  );
  const [smsNote, setSmsNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const client = createApiClient();

  const handleSelectLanguage = (code: 'am' | 'om' | 'ti' | 'en') => {
    setSelectedLang(code);
    setStep(2);
    setSmsNote(null);
    setScreenText('1. Nearest One-Stop Center\n2. 72-Hour Medical Info\n3. Call 7711 Info');
  };

  const handleSelectTopic = async (topicKey: string) => {
    setBusy(true);
    const localReply = TOPIC_RESPONSES[selectedLang]?.[topicKey] ?? TOPIC_RESPONSES.en![topicKey]!;
    try {
      const ussdRes = await client.sendUssd({
        sessionId: 'roadmap-preview',
        serviceCode: '*7711#',
        text: `${selectedLang}*${topicKey}`,
      });
      setScreenText(ussdRes.simulated ? localReply : ussdRes.message);
      const smsRes = await client.sendSmsInbound({
        keyword: topicKey === '1' ? 'CENTER' : 'HELP',
        locale: selectedLang,
      });
      setSmsNote(smsRes.reply);
    } catch {
      setScreenText(localReply);
      setSmsNote('Offline preview loaded from static reviewed guidance.');
    } finally {
      setStep(3);
      setBusy(false);
    }
  };

  const resetPreview = () => {
    setStep(1);
    setSmsNote(null);
    setScreenText('1. Amharic (አማርኛ)\n2. Afaan Oromoo\n3. Tigrinya\n4. English');
  };

  return (
    <section
      className="sp-settings-card"
      style={{ marginTop: '14px' }}
      aria-label="USSD & Low-Bandwidth Roadmap"
    >
      <div
        className="banner-row"
        style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="card-kicker" style={{ margin: 0 }}>
            USSD &amp; LOW-BANDWIDTH ROADMAP
          </span>
          <span className="badge warn">PHASE 2 TELECOM ROADMAP · SIMULATED PREVIEW</span>
        </div>
        {onOpenFullDemo && (
          <button type="button" className="sp-outline-pill" onClick={onOpenFullDemo}>
            Open full dialer demo →
          </button>
        )}
      </div>

      <p className="hint" style={{ marginTop: '6px' }}>
        How Kokeb reaches feature phones and 2G networks across Ethiopia via <code>*884#</code> /{' '}
        <code>*7711#</code> USSD and SMS fallback. Connected to <code>/api/v1/ussd</code> and{' '}
        <code>/api/v1/sms/inbound</code> with automatic offline fixture fallback.
      </p>

      <div
        style={{
          display: 'grid',
          gap: '14px',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          alignItems: 'start',
          marginTop: '10px',
        }}
      >
        <div
          className="panel"
          style={{ margin: 0, display: 'grid', gap: '10px' }}
          aria-label="Simulated feature phone USSD screen"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.9rem' }}>Feature-Phone Preview (*7711#)</strong>
            <span className="badge">Screen {step} of 3</span>
          </div>

          <pre
            style={{
              margin: 0,
              padding: '12px',
              borderRadius: '10px',
              border: '1px solid var(--sp-border, #2a382e)',
              background: 'var(--sp-bg, #0b120d)',
              color: 'var(--sp-text, #eef3ea)',
              whiteSpace: 'pre-wrap',
              fontSize: '0.86rem',
              lineHeight: 1.5,
              minHeight: '92px',
            }}
          >
            {screenText}
          </pre>

          {step === 1 && (
            <div className="sp-msg-actions" style={{ margin: 0, gap: '6px', flexWrap: 'wrap' }}>
              {LANG_CHOICES.map((langOpt) => (
                <button
                  key={langOpt.key}
                  type="button"
                  className="sp-outline-pill"
                  onClick={() => handleSelectLanguage(langOpt.code)}
                >
                  {langOpt.label}
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="sp-msg-actions" style={{ margin: 0, gap: '6px', flexWrap: 'wrap' }}>
              {TOPIC_CHOICES.map((topic) => (
                <button
                  key={topic.key}
                  type="button"
                  disabled={busy}
                  className="sp-chat-send"
                  onClick={() => void handleSelectTopic(topic.key)}
                >
                  {topic.label}
                </button>
              ))}
              <button type="button" className="sp-outline-pill" onClick={resetPreview}>
                Back
              </button>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gap: '8px' }}>
              {smsNote && (
                <p className="hint" style={{ margin: 0 }}>
                  <strong>SMS gateway preview:</strong> {smsNote}
                </p>
              )}
              <p
                className="badge warn"
                role="note"
                style={{ whiteSpace: 'normal', lineHeight: 1.4 }}
              >
                SIMULATED USSD PREVIEW — Requires Ethio telecom / Safaricom shortcode partnership
                for live deployment.
              </p>
              <div>
                <button type="button" className="sp-outline-pill" onClick={resetPreview}>
                  Restart USSD preview
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="panel" style={{ margin: 0, display: 'grid', gap: '10px' }}>
          <strong style={{ fontSize: '0.92rem' }}>Low-Bandwidth &amp; Offline Readiness</strong>
          <ul className="sp-report-list" style={{ margin: 0 }}>
            <li>
              <strong>Offline PWA Shell (sw.js)</strong> — <span className="badge">Active</span>
            </li>
            <li>
              <strong>On-Device NLP &amp; Static JSON Guidance</strong> —{' '}
              <span className="badge">Active (Zero data required after load)</span>
            </li>
            <li>
              <strong>USSD &amp; SMS Gateway</strong> —{' '}
              <span className="badge warn">Built in API, awaiting telecom partnership</span>
            </li>
          </ul>
          <p className="hint" style={{ margin: 0 }}>
            Emergency helpline numbers remain hardcoded from reviewed static records: National GBV
            Helpline <strong>7711</strong> (toll-free), EWLA <strong>+251 11 550 8394</strong>, and
            Police <strong>991</strong>.
          </p>
        </div>
      </div>
    </section>
  );
}
