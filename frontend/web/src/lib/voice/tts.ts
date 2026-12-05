import type { Language } from '@safe-path/shared';

export interface TtsCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface TtsProvider {
  readonly id: string;
  readonly label: string;
  isSupported(): boolean;
  speak(text: string, language: Language, callbacks?: TtsCallbacks): void;
  pause(): void;
  resume(): void;
  stop(): void;
}

const BCP47_MAP: Record<Language, string> = {
  en: 'en-US',
  am: 'am-ET',
  om: 'om-ET',
  ti: 'ti-ET',
};

/**
 * Browser Web Speech Synthesis provider.
 * Never auto-plays; speaks only when explicitly triggered by the user.
 */
export class WebSpeechTtsProvider implements TtsProvider {
  readonly id = 'web-speech-tts';
  readonly label = 'Browser Speech Synthesis';

  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  speak(text: string, language: Language, callbacks: TtsCallbacks = {}): void {
    if (!this.isSupported()) {
      callbacks.onError?.('Audio playback is not available in this browser.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = BCP47_MAP[language];
      utterance.rate = 0.95;
      utterance.onstart = () => callbacks.onStart?.();
      utterance.onend = () => callbacks.onEnd?.();
      utterance.onerror = () => {
        callbacks.onError?.('Audio playback could not complete. Text remains available.');
        callbacks.onEnd?.();
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      callbacks.onError?.('Audio playback could not start.');
      callbacks.onEnd?.();
    }
  }

  pause(): void {
    if (this.isSupported()) {
      window.speechSynthesis.pause();
    }
  }

  resume(): void {
    if (this.isSupported()) {
      window.speechSynthesis.resume();
    }
  }

  stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
  }
}

export function createTtsProvider(): TtsProvider {
  return new WebSpeechTtsProvider();
}
