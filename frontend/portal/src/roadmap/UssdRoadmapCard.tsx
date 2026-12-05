import { API_BASE_PATH, API_ROUTES } from '@safe-path/shared';
import { Card, Eyebrow } from '@safe-path/ui';
import { useState } from 'react';

type ScreenStep = 1 | 2 | 3;

const LANG_CHOICES = [
  { key: '1', label: '1. Amharic (አማርኛ)', code: 'am' as const },
  { key: '2', label: '2. Afaan Oromoo', code: 'om' as const },
  { key: '3', label: '3. Tigrinya (ትግርኛ)', code: 'ti' as const },
  { key: '4', label: '4. English', code: 'en' as const },
];

const TOPIC_CHOICES = [
  { key: '1', label: '1. Nearest One-Stop Center' },
  { key: '2', label: '2. 72-Hour Medical Info' },
  { key: '3', label: '3. Call 7711 Info' },
];

const TOPIC_RESPONSES: Record<string, Record<string, string>> = {
  en: {
    '1': 'Nearest One-Stop Center: Gandhi Memorial Hospital (Kirkos, Addis Ababa) — 24/7 confidential care. Helpline: 7711.',
    '2': '72-Hour Medical Care: Free HIV prevention (PEP) & emergency treatment available within 72h at One-Stop Centers. Call 7711.',
    '3': 'Verified Helpline: National GBV Helpline 7711 (toll-free EWLA), EWLA +251 11 550 8394, Police 991.',
  },
  am: {
    '1': 'በቅርብ ያለ ማዕከል፦ ጋንዲ መታሰቢያ ሆስፒታል (አዲስ አበባ) — የ24 ሰዓት አገልግሎት። ነጻ መስመር፦ 7711።',
    '2': 'የ72 ሰዓት ህክምና፦ ነጻ የHIV መከላከያ (PEP) በ72 ሰዓት ውስጥ ይገኛል። ነጻ መስመር፦ 7711።',
    '3': 'ብሔራዊ መስመር፦ 7711 (ነጻ EWLA)፣ +251 11 550 8394፣ ፖሊስ 991።',
  },
  om: {
    '1': 'Wiirtuu dhiyoo: Hospitaala Yaadannoo Gaandii (Finfinnee) — 24/7. Bilisa: 7711.',
    '2': 'Yaala sa’aatii 72: Ittisni HIV (PEP) sa’aatii 72 keessatti ni kennama. Bilisa: 7711.',
    '3': 'Bilbila bilisaa: 7711 (EWLA), +251 11 550 8394, Poolisii 991.',
  },
  ti: {
    '1': 'ቀረባ ማእከል፦ ሆስፒታል መዘከርታ ጋንዲ (ኣዲስ ኣበባ) — 24/7። ነጻ መስመር፦ 7711።',
    '2': 'ናይ 72 ሰዓት ሕክምና፦ ነጻ PEP ኣብ 72 ሰዓት ይርከብ። መስመር፦ 7711።',
    '3': 'መስመር ሓገዝ፦ 7711 (ነጻ EWLA)፣ +251 11 550 8394፣ ፖሊስ 991።',
  },
};

export function UssdRoadmapCard() {
  const [step, setStep] = useState<ScreenStep>(1);
  const [lang, setLang] = useState<'am' | 'om' | 'ti' | 'en'>('en');
  const [screenText, setScreenText] = useState(
    '1. Amharic (አማርኛ)\n2. Afaan Oromoo\n3. Tigrinya\n4. English',
  );
  const [smsNote, setSmsNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectLanguage = (code: 'am' | 'om' | 'ti' | 'en') => {
    setLang(code);
    setStep(2);
    setSmsNote(null);
    setScreenText('1. Nearest One-Stop Center\n2. 72-Hour Medical Info\n3. Call 7711 Info');
  };

  const selectTopic = async (topicKey: string) => {
    setBusy(true);
    const localReply = TOPIC_RESPONSES[lang]?.[topicKey] ?? TOPIC_RESPONSES.en![topicKey]!;
    const isMockMode =
      typeof import.meta !== 'undefined' && import.meta.env?.['VITE_MOCK_MODE'] === 'true';

    if (isMockMode) {
      setScreenText(localReply);
      setSmsNote('SMS fallback fixture active (mock mode).');
      setStep(3);
      setBusy(false);
      return;
    }

    try {
      const base = (
        (typeof import.meta !== 'undefined'
          ? (import.meta.env?.['VITE_API_BASE_URL'] as string | undefined)
          : undefined) ?? API_BASE_PATH
      ).replace(/\/$/, '');
      const controller = new AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(`${base}${API_ROUTES.USSD}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            sessionId: 'portal-roadmap-preview',
            serviceCode: '*7711#',
            text: `${lang}*${topicKey}`,
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { simulated?: boolean; message?: string };
          setScreenText(!data.simulated && data.message ? data.message : localReply);
        } else {
          setScreenText(localReply);
        }
        const smsRes = await fetch(`${base}${API_ROUTES.SMS_INBOUND}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ keyword: topicKey === '1' ? 'CENTER' : 'HELP', locale: lang }),
          signal: controller.signal,
        }).catch(() => null);
        if (smsRes?.ok) {
          const smsData = (await smsRes.json()) as { reply?: string };
          setSmsNote(smsData.reply ?? null);
        }
      } finally {
        globalThis.clearTimeout(timer);
      }
    } catch {
      setScreenText(localReply);
      setSmsNote('Simulated offline fallback (backend not connected).');
    } finally {
      setStep(3);
      setBusy(false);
    }
  };

  const restart = () => {
    setStep(1);
    setSmsNote(null);
    setScreenText('1. Amharic (አማርኛ)\n2. Afaan Oromoo\n3. Tigrinya\n4. English');
  };

  return (
    <div className="grid gap-4">
      <header className="rounded-[18px] border border-[#c5d8bc] bg-[#eef5eb] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>Phase 2 Telecom Roadmap</Eyebrow>
          <span className="inline-flex items-center rounded-full border border-[#c8841a] bg-[#f8f1df] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7a4b06]">
            Simulated / Phase 2 Partnership
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl text-[#1c261e]">
          USSD &amp; Low-Bandwidth Roadmap (*884# / *7711#)
        </h1>
        <p className="mt-1 text-sm text-[#6c7268]">
          Interactive feature-phone flow demonstrating how Kokeb scales to 2G &amp; non-smartphone
          devices across Ethiopia without internet access.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="org-portal-card grid gap-3 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[#1c261e]">Simulated Feature-Phone Screen</h2>
            <span className="rounded-full bg-[#dfeae2] px-2.5 py-0.5 text-xs font-semibold text-[#1b4332]">
              Screen {step} of 3
            </span>
          </div>

          <pre className="min-h-[100px] whitespace-pre-wrap rounded-[12px] border border-[#2a382e] bg-[#0b120d] p-4 text-sm leading-relaxed text-[#eef3ea]">
            {screenText}
          </pre>

          {step === 1 && (
            <div className="flex flex-wrap gap-2">
              {LANG_CHOICES.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className="border border-[#c5d8bc] bg-[#f4f1e8] px-3 py-1.5 text-xs font-medium text-[#1c261e]"
                  onClick={() => selectLanguage(opt.code)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-wrap gap-2">
              {TOPIC_CHOICES.map((topic) => (
                <button
                  key={topic.key}
                  type="button"
                  disabled={busy}
                  className="org-btn-primary px-3 py-1.5 text-xs font-medium"
                  onClick={() => void selectTopic(topic.key)}
                >
                  {topic.label}
                </button>
              ))}
              <button
                type="button"
                className="border border-[#e5e0d4] bg-white px-3 py-1.5 text-xs text-[#6c7268]"
                onClick={restart}
              >
                Back
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-2">
              {smsNote && (
                <p className="text-xs text-[#44574a]">
                  <strong>SMS response preview:</strong> {smsNote}
                </p>
              )}
              <p
                role="note"
                className="rounded-[10px] border border-[#c8841a] bg-[#f8f1df] px-3 py-2 text-xs font-medium text-[#7a4b06]"
              >
                SIMULATED USSD PREVIEW — Requires Ethio telecom / Safaricom shortcode partnership
                for live deployment.
              </p>
              <button
                type="button"
                className="w-fit border border-[#c5d8bc] bg-white px-3 py-1.5 text-xs font-semibold text-[#1b4332]"
                onClick={restart}
              >
                Restart preview
              </button>
            </div>
          )}
        </Card>

        <Card className="org-portal-card grid content-start gap-3 bg-white p-5">
          <h2 className="font-semibold text-[#1c261e]">Low-Bandwidth &amp; Offline Proof Points</h2>
          <ul className="grid gap-2.5 text-sm text-[#44574a]">
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#e5e0d4] bg-[#f4f1e8] px-3 py-2">
              <strong>Offline PWA Shell (sw.js)</strong>
              <span className="rounded-full bg-[#dfeae2] px-2.5 py-0.5 text-xs font-semibold text-[#1b4332]">
                Active
              </span>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#e5e0d4] bg-[#f4f1e8] px-3 py-2">
              <strong>On-Device NLP &amp; Static JSON Guidance</strong>
              <span className="rounded-full bg-[#dfeae2] px-2.5 py-0.5 text-xs font-semibold text-[#1b4332]">
                Active (Zero data required after load)
              </span>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#e5e0d4] bg-[#f4f1e8] px-3 py-2">
              <strong>USSD &amp; SMS Gateway</strong>
              <span className="rounded-full border border-[#c8841a] bg-[#f8f1df] px-2.5 py-0.5 text-xs font-semibold text-[#7a4b06]">
                Built in API, awaiting telecom partnership
              </span>
            </li>
          </ul>
          <p className="text-xs leading-relaxed text-[#6c7268]">
            Endpoints ready in backend: <code>/api/v1/ussd</code> and{' '}
            <code>/api/v1/sms/inbound</code>. Emergency numbers remain static and reviewed: National
            Helpline <strong>7711</strong>, EWLA <strong>+251 11 550 8394</strong>, Police{' '}
            <strong>991</strong>.
          </p>
        </Card>
      </div>
    </div>
  );
}
