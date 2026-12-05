export type DemoChatSender = 'user' | 'volunteer';

export interface DemoVolunteer {
  id: string;
  name: string;
  specialty: string;
  languages: string[];
  active: boolean;
}

export interface DemoChatMessage {
  id: string;
  volunteerId: string;
  sender: DemoChatSender;
  text: string;
  createdAt: string;
}

export const DEMO_VOLUNTEERS: DemoVolunteer[] = [
  {
    id: 'demo-vol-1',
    name: 'Hanna T.',
    specialty: 'Trauma listening & 72h care guidance',
    languages: ['English', 'Amharic'],
    active: true,
  },
];

const DEMO_CHAT_KEY = 'kokeb_demo_volunteer_chat_v1';
const DEMO_CHAT_EVENT = 'kokeb-demo-volunteer-chat';
type BrowserStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};
type BrowserGlobal = {
  localStorage?: BrowserStorage;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
  dispatchEvent?: (event: Event) => boolean;
};
const browser = globalThis as BrowserGlobal;

function readMessages(): DemoChatMessage[] {
  if (!browser.localStorage) return [];
  try {
    const raw = browser.localStorage.getItem(DEMO_CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DemoChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMessages(messages: DemoChatMessage[]): void {
  if (!browser.localStorage) return;
  try {
    browser.localStorage.setItem(DEMO_CHAT_KEY, JSON.stringify(messages));
    if (browser.dispatchEvent && typeof Event !== 'undefined')
      browser.dispatchEvent(new Event(DEMO_CHAT_EVENT));
  } catch {
    // Demo bridge is best-effort when browser storage is unavailable.
  }
}

export function listDemoChatMessages(volunteerId: string): DemoChatMessage[] {
  return readMessages().filter((message) => message.volunteerId === volunteerId);
}

export function addDemoChatMessage(
  input: Omit<DemoChatMessage, 'id' | 'createdAt'>,
): DemoChatMessage {
  const message: DemoChatMessage = {
    ...input,
    id: `demo-chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  writeMessages([...readMessages(), message]);
  return message;
}

export function subscribeToDemoChat(listener: () => void): () => void {
  const onChange = () => listener();
  browser.addEventListener?.(DEMO_CHAT_EVENT, onChange);
  browser.addEventListener?.('storage', onChange);
  return () => {
    browser.removeEventListener?.(DEMO_CHAT_EVENT, onChange);
    browser.removeEventListener?.('storage', onChange);
  };
}
