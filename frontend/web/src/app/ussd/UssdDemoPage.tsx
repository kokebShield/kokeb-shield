import { API_BASE_PATH, API_ROUTES } from '@safe-path/shared';
import { USSD_MENU } from '@safe-path/content';
import { useMemo, useRef, useState } from 'react';

function apiEndpoint(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (!configured) return '/api/ussd';
  return `${configured.replace(/\/api\/v1\/?$/, '')}/api/ussd`;
}

function ttsEndpoint(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (!configured) return `${API_BASE_PATH}${API_ROUTES.VOICE_TTS}`;
  return `${configured.replace(/\/$/, '')}${API_ROUTES.VOICE_TTS}`;
}

function mockScreen(input: string): { screen: string; end: boolean } {
  const suffix = ' 9 Back 0 Exit';
  const withControls = (text: string) => `${text.slice(0, 160 - suffix.length)}${suffix}`;
  if (input === '0' || input === '00')
    return { screen: 'Session ended. Dial again to start.', end: true };
  const path = input ? input.split('*').filter(Boolean) : [];
  if (path.length === 0)
    return {
      screen: withControls(`${USSD_MENU.title} ${USSD_MENU.serviceCode}\n1 Language\n2 Main menu`),
      end: false,
    };
  if (path.at(-1) === '9') {
    if (path[0] === '1' && path.length >= 3) path.splice(2);
    else if (path[0] === '2' && path.length >= 2) path.splice(1);
    else path.pop();
  }
  if (path.length === 0)
    return {
      screen: withControls(`${USSD_MENU.title} ${USSD_MENU.serviceCode}\n1 Language\n2 Main menu`),
      end: false,
    };
  let language = 'en';
  let choice: string | undefined;
  if (path[0] === '1') {
    if (!path[1]) return { screen: withControls(USSD_MENU.language.screen), end: false };
    language = USSD_MENU.language.options[path[1]] ?? '';
    choice = path[2];
  } else if (path[0] === '2') choice = path[1];
  const menu = USSD_MENU.menus[language] ?? USSD_MENU.menus.en!;
  if (!language || !choice)
    return { screen: withControls(menu.main ?? USSD_MENU.menus.en!.main!), end: false };
  return { screen: withControls(menu[choice] ?? `Invalid choice.\n${menu.main!}`), end: false };
}

export function UssdDemoPage({
  onBack,
  onQuickExit,
}: {
  onBack: () => void;
  onQuickExit: () => void;
}) {
  const [dial, setDial] = useState('');
  const [path, setPath] = useState('');
  const [sessionId] = useState(() => `demo-${crypto.randomUUID()}`);
  const [screen, setScreen] = useState('Dial *000# and press Call. Browser simulation.');
  const [ended, setEnded] = useState(false);
  const [usingMock, setUsingMock] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const counter = useMemo(() => screen.length, [screen]);
  const pressKey = (key: string) => setDial((current) => `${current}${key}`);
  const clear = () => setDial('');

  const voiceLanguage = () => {
    const selected = path.startsWith('1*')
      ? USSD_MENU.language.options[path.split('*')[1] ?? '']
      : 'en';
    if (selected === 'am') return 'am-ET';
    if (selected === 'om') return 'om-ET';
    if (selected === 'ti') return 'ti-ET';
    return 'en-US';
  };

  const speakWithBrowser = () => {
    if (!('speechSynthesis' in window)) {
      setVoiceStatus('Audio is not available on this device.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(screen);
    utterance.lang = voiceLanguage();
    const matchingVoice = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith(utterance.lang.slice(0, 2)));
    if (matchingVoice) utterance.voice = matchingVoice;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const listen = async () => {
    setVoiceStatus('');
    try {
      const response = await fetch(ttsEndpoint(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: screen,
          language: path.startsWith('1*')
            ? (USSD_MENU.language.options[path.split('*')[1] ?? ''] ?? 'en')
            : 'en',
          speakerName: 'Selam',
        }),
      });
      if (!response.ok) throw new Error('TTS unavailable');
      const result = (await response.json()) as { audioBase64: string; mimeType: string };
      audioRef.current?.pause();
      const audio = new Audio(`data:${result.mimeType};base64,${result.audioBase64}`);
      audioRef.current = audio;
      setIsSpeaking(true);
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => {
        setIsSpeaking(false);
        speakWithBrowser();
      };
      await audio.play();
    } catch {
      setVoiceStatus('Online voice unavailable; using device voice.');
      speakWithBrowser();
    }
  };

  const requestScreen = async (input: string) => {
    const mock = () => {
      setUsingMock(true);
      const result = mockScreen(input);
      setScreen(result.screen);
      setEnded(result.end);
    };
    try {
      const response = await fetch(apiEndpoint(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, input }),
      });
      if (!response.ok) return mock();
      const result = (await response.json()) as { screen: string; end: boolean };
      setUsingMock(false);
      setScreen(result.screen);
      setEnded(result.end);
    } catch {
      mock();
    }
  };

  const call = () => {
    if (dial !== USSD_MENU.serviceCode)
      return setScreen('Use the demo code *000# only. No real shortcode is connected.');
    setPath('');
    setEnded(false);
    void requestScreen('');
    setDial('');
  };

  const send = () => {
    if (ended || !dial) return;
    const nextPath = path ? `${path}*${dial}` : dial;
    setPath(nextPath);
    void requestScreen(nextPath);
    setDial('');
  };

  return (
    <section className="ussd-demo-page" aria-label="USSD simulator">
      <div className="ussd-demo-header">
        <div>
          <span className="ussd-demo-banner">SIMULATION · not a real USSD service</span>
          <h1>Feature-phone safety access</h1>
          <p>
            Access reviewed safety information without data or a smartphone using the access code{' '}
            <strong>*000#</strong>.
          </p>
        </div>
        <div className="sp-professional-actions">
          <button type="button" className="sp-outline-pill" onClick={onBack}>
            Back to Help Chat
          </button>
          <button type="button" className="sp-quick-exit" onClick={onQuickExit}>
            Quick Exit
          </button>
        </div>
      </div>
      <div className="ussd-demo-layout">
        <div className="ussd-phone-wrap">
          <div className="ussd-phone" aria-label="USSD phone simulator">
            <div className="ussd-phone-speaker" />
            <div className="ussd-screen">
              <span className="ussd-network">SIMULATION · *000#</span>
              <p>{screen}</p>
              <small>
                {counter}/160 characters{usingMock ? ' · offline mock' : ''}
              </small>
            </div>
            <div className="ussd-screen-actions">
              <button type="button" onClick={listen} disabled={isSpeaking}>
                {isSpeaking ? 'Speaking...' : 'Listen'}
              </button>
              <span>Voice guidance for this screen</span>
            </div>
            {voiceStatus && (
              <p className="ussd-voice-status" role="status">
                {voiceStatus}
              </p>
            )}
            <label className="ussd-dial-label" htmlFor="ussd-dial">
              Dial or enter a choice
            </label>
            <input
              id="ussd-dial"
              className="ussd-dial"
              value={dial}
              onChange={(event) => setDial(event.target.value.replace(/[^0-9*#]/g, ''))}
            />
            <div className="ussd-keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((key) => (
                <button key={key} type="button" onClick={() => pressKey(key)}>
                  {key}
                </button>
              ))}
            </div>
            <div className="ussd-phone-actions">
              <button type="button" className="ussd-call" onClick={call}>
                Call
              </button>
              <button type="button" onClick={send} disabled={ended}>
                Send
              </button>
              <button type="button" onClick={clear}>
                Clear
              </button>
            </div>
            {ended && (
              <p className="ussd-ended" role="status">
                Session ended. No session data was saved.
              </p>
            )}
          </div>
        </div>
        <aside className="ussd-info-card">
          <span className="sp-eyebrow">SAFE PATH ACCESS</span>
          <h2>Support on a basic phone</h2>
          <p>
            Choose a language, select the support you need, and listen to the current screen when
            voice guidance is available on this device.
          </p>
          <ul>
            <li>Dial the placeholder *000#</li>
            <li>Choose a language and menu option</li>
            <li>Use 9 to go back and 0 to exit</li>
          </ul>
          <p className="hint">
            This browser preview does not contact telecom networks or send calls and messages. A
            real phone may still keep dialling history.
          </p>
        </aside>
      </div>
    </section>
  );
}
