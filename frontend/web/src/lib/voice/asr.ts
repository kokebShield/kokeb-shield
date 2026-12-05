import type { Language } from '@safe-path/shared';

export interface AsrResult {
  transcript: string;
  language: Language;
  isFinal: boolean;
}

export interface AsrCallbacks {
  onResult: (result: AsrResult) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface AsrProvider {
  readonly id: string;
  readonly label: string;
  readonly requiresExternalConsent: boolean;
  isSupported(): boolean;
  start(language: Language, callbacks: AsrCallbacks): void;
  stop(): void;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const BCP47_MAP: Record<Language, string> = {
  en: 'en-US',
  am: 'am-ET',
  om: 'om-ET',
  ti: 'ti-ET',
};

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

/**
 * Browser Web Speech API provider.
 * Runs via browser speech engine; no raw audio is persisted by Safe Path.
 */
export class WebSpeechAsrProvider implements AsrProvider {
  readonly id = 'web-speech-asr';
  readonly label = 'Browser Speech Recognition';
  readonly requiresExternalConsent = true;
  private recognition: BrowserSpeechRecognition | null = null;

  isSupported(): boolean {
    return getSpeechRecognitionCtor() !== null;
  }

  start(language: Language, callbacks: AsrCallbacks): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError(
        'Speech recognition is not supported in this browser. You can type instead.',
      );
      callbacks.onEnd();
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = BCP47_MAP[language];
      rec.interimResults = true;
      rec.continuous = false;

      rec.onresult = (event) => {
        const parts: string[] = [];
        let isFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          const alt = item?.[0];
          if (alt?.transcript) {
            parts.push(alt.transcript);
          }
          if (item?.isFinal) {
            isFinal = true;
          }
        }
        callbacks.onResult({
          transcript: parts.join(' ').trim(),
          language,
          isFinal,
        });
      };

      rec.onerror = (event) => {
        const code = event.error ?? 'unknown';
        const message =
          code === 'not-allowed' || code === 'service-not-allowed'
            ? 'Microphone permission was denied. You can continue by typing.'
            : code === 'no-speech'
              ? 'No speech was detected. You can try again or type your message.'
              : 'Voice input could not start. You can continue by typing.';
        callbacks.onError(message);
      };

      rec.onend = () => {
        this.recognition = null;
        callbacks.onEnd();
      };

      this.recognition = rec;
      rec.start();
    } catch {
      this.recognition = null;
      callbacks.onError('Voice input could not start. You can continue by typing.');
      callbacks.onEnd();
    }
  }

  stop(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors if already stopped.
      }
      this.recognition = null;
    }
  }
}

export function createAsrProvider(): AsrProvider {
  return new WebSpeechAsrProvider();
}
