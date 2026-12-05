import type { ReportBuilderState } from '../../app/helper/reportBuilder.js';
import type { SituationSummary } from '../../app/helper/situationSummary.js';
import { decryptVaultRecord, deriveVaultKey, encryptVaultRecord } from './vault.js';

const DB_NAME = 'cycle_local_store';
const DB_VERSION = 1;
const STORE_NAME = 'cache_v1';
const RECORD_KEY = 'profile_blob';

export interface SavedChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  aiBadge?: string;
  followUpQuestion?: string | null;
  suggestedActions?: string[];
  nextSteps?: string[];
  showPictureCards?: boolean;
  openClock?: boolean;
  report?: {
    date: string;
    timing: string;
    location: string;
    concernSummary: string;
    supportNeeded: string;
    recommendedContacts: Array<{ id: string; name: string; phone?: string; city: string }>;
    plainText: string;
  };
}

export interface SavedPrivateNote {
  id: string;
  note: string;
  hashHex: string;
  timestamp: string;
}

export interface SavedReminder {
  id: string;
  date: string;
  label: string;
}

export interface SavedCareProgress {
  hoursElapsed: number;
  washChecklist: number[];
  reminders: SavedReminder[];
}

export interface SavedReferralRecord {
  id: string;
  code: string;
  revokeToken: string;
  outOfBandKey: string;
  serviceId: string;
  scopes: string[];
  summary: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  offlineFallback: boolean;
}

export interface SurvivorHistorySnapshot {
  version: 1;
  approved: boolean;
  updatedAt: string;
  timingStatus: 'within72' | 'past72' | null;
  chatHistory: SavedChatMessage[];
  userMessages: string[];
  situationSummary?: SituationSummary;
  reportDraft?: ReportBuilderState;
  notes: SavedPrivateNote[];
  careProgress: SavedCareProgress;
  referrals: SavedReferralRecord[];
}

interface StoredEncryptedBlob {
  version: 1;
  salt: number[];
  iv: number[];
  ciphertext: number[];
}

interface ActiveVaultSession {
  key: CryptoKey;
  salt: Uint8Array;
}

let activeSession: ActiveVaultSession | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();
let sessionEpoch = 0;

export function flushSurvivorHistory(): Promise<void> {
  return writeQueue.then(
    () => undefined,
    () => undefined,
  );
}

export const DEFAULT_CARE_PROGRESS: SavedCareProgress = {
  hoursElapsed: 12,
  washChecklist: [],
  reminders: [{ id: 'rem-1', date: '2026-12-07', label: 'Routine wellness check' }],
};

export function createEmptyHistorySnapshot(approved = true): SurvivorHistorySnapshot {
  return {
    version: 1,
    approved,
    updatedAt: new Date().toISOString(),
    timingStatus: null,
    chatHistory: [],
    userMessages: [],
    notes: [],
    careProgress: {
      hoursElapsed: DEFAULT_CARE_PROGRESS.hoursElapsed,
      washChecklist: [...DEFAULT_CARE_PROGRESS.washChecklist],
      reminders: DEFAULT_CARE_PROGRESS.reminders.map((r) => ({ ...r })),
    },
    referrals: [],
  };
}

function resolveIndexedDb(customIdb?: IDBFactory): IDBFactory | null {
  if (customIdb) return customIdb;
  if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  return null;
}

function openHistoryDatabase(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Unable to open encrypted history store.'));
  });
}

async function readEncryptedBlob(idb: IDBFactory): Promise<StoredEncryptedBlob | null> {
  const db = await openHistoryDatabase(idb);
  try {
    return await new Promise<StoredEncryptedBlob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        const result = req.result as StoredEncryptedBlob | undefined;
        if (
          result &&
          result.version === 1 &&
          Array.isArray(result.salt) &&
          Array.isArray(result.iv) &&
          Array.isArray(result.ciphertext)
        ) {
          resolve(result);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read encrypted history.'));
    });
  } finally {
    db.close();
  }
}

async function writeEncryptedBlob(idb: IDBFactory, blob: StoredEncryptedBlob): Promise<void> {
  const db = await openHistoryDatabase(idb);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(blob, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to write encrypted history.'));
    });
  } finally {
    db.close();
  }
}

async function encryptWithSession(
  session: ActiveVaultSession,
  snapshot: SurvivorHistorySnapshot,
): Promise<StoredEncryptedBlob> {
  const payload: SurvivorHistorySnapshot = {
    ...snapshot,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const encrypted = await encryptVaultRecord(session.key, payload);
  return {
    version: 1,
    salt: Array.from(session.salt),
    iv: Array.from(encrypted.iv),
    ciphertext: Array.from(new Uint8Array(encrypted.ciphertext)),
  };
}

function normalizeSnapshot(raw: unknown): SurvivorHistorySnapshot {
  const base = createEmptyHistorySnapshot(true);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<SurvivorHistorySnapshot>;
  return {
    version: 1,
    approved: typeof obj.approved === 'boolean' ? obj.approved : true,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
    timingStatus:
      obj.timingStatus === 'within72' || obj.timingStatus === 'past72' ? obj.timingStatus : null,
    chatHistory: Array.isArray(obj.chatHistory) ? obj.chatHistory : [],
    userMessages: Array.isArray(obj.userMessages) ? obj.userMessages : [],
    ...(obj.situationSummary && typeof obj.situationSummary === 'object'
      ? { situationSummary: obj.situationSummary }
      : {}),
    ...(obj.reportDraft && typeof obj.reportDraft === 'object'
      ? { reportDraft: obj.reportDraft }
      : {}),
    notes: Array.isArray(obj.notes) ? obj.notes : [],
    careProgress: {
      hoursElapsed:
        typeof obj.careProgress?.hoursElapsed === 'number'
          ? obj.careProgress.hoursElapsed
          : base.careProgress.hoursElapsed,
      washChecklist: Array.isArray(obj.careProgress?.washChecklist)
        ? obj.careProgress.washChecklist
        : [],
      reminders: Array.isArray(obj.careProgress?.reminders)
        ? obj.careProgress.reminders
        : base.careProgress.reminders,
    },
    referrals: Array.isArray(obj.referrals) ? obj.referrals : [],
  };
}

export function isHistorySessionUnlocked(): boolean {
  return activeSession !== null;
}

export function lockSurvivorHistorySession(): void {
  sessionEpoch += 1;
  activeSession = null;
}

export async function hasEncryptedHistory(customIdb?: IDBFactory): Promise<boolean> {
  const idb = resolveIndexedDb(customIdb);
  if (!idb) return false;
  try {
    const existing = await readEncryptedBlob(idb);
    return existing !== null;
  } catch {
    return false;
  }
}

export async function unlockSurvivorHistory(
  pin: string,
  customIdb?: IDBFactory,
): Promise<{ snapshot: SurvivorHistorySnapshot; existed: boolean }> {
  const myEpoch = ++sessionEpoch;
  const idb = resolveIndexedDb(customIdb);
  if (!pin || pin.length < 4) {
    throw new Error('Passcode required to unlock protected history.');
  }

  if (idb) {
    const existing = await readEncryptedBlob(idb);
    if (myEpoch !== sessionEpoch) {
      throw new Error('Workspace session changed before unlock completed.');
    }
    if (existing) {
      const salt = new Uint8Array(existing.salt);
      const iv = new Uint8Array(existing.iv);
      const ciphertext = new Uint8Array(existing.ciphertext).buffer;
      let key: CryptoKey;
      try {
        key = await deriveVaultKey(pin, salt);
        const decrypted = await decryptVaultRecord(key, iv, ciphertext);
        if (myEpoch !== sessionEpoch) {
          throw new Error('Workspace session changed before unlock completed.');
        }
        activeSession = { key, salt };
        return { snapshot: normalizeSnapshot(decrypted), existed: true };
      } catch (err) {
        if (myEpoch === sessionEpoch) {
          activeSession = null;
        }
        throw new Error('Incorrect passcode. Protected records remain locked.', { cause: err });
      }
    }
  }

  const freshSalt = crypto.getRandomValues(new Uint8Array(16));
  const freshKey = await deriveVaultKey(pin, freshSalt);
  if (myEpoch !== sessionEpoch) {
    throw new Error('Workspace session changed before unlock completed.');
  }
  const initialSnapshot = createEmptyHistorySnapshot(true);
  const session: ActiveVaultSession = { key: freshKey, salt: freshSalt };

  if (idb) {
    const blob = await encryptWithSession(session, initialSnapshot);
    if (myEpoch !== sessionEpoch) {
      throw new Error('Workspace session changed before unlock completed.');
    }
    await writeEncryptedBlob(idb, blob);
  }
  if (myEpoch !== sessionEpoch) {
    throw new Error('Workspace session changed before unlock completed.');
  }
  activeSession = session;
  return { snapshot: initialSnapshot, existed: false };
}

export async function saveSurvivorHistory(
  snapshot: SurvivorHistorySnapshot,
  customIdb?: IDBFactory,
): Promise<boolean> {
  const session = activeSession;
  if (!session) {
    throw new Error('Workspace is locked.');
  }
  if (!snapshot.approved) {
    return false;
  }
  const idb = resolveIndexedDb(customIdb);
  if (!idb) {
    return false;
  }
  const runWrite = writeQueue.then(async () => {
    const blob = await encryptWithSession(session, snapshot);
    await writeEncryptedBlob(idb, blob);
  });
  writeQueue = runWrite.catch(() => undefined);
  await runWrite;
  return true;
}

export async function rekeySurvivorHistory(
  newPin: string,
  snapshot: SurvivorHistorySnapshot,
  customIdb?: IDBFactory,
): Promise<void> {
  const idb = resolveIndexedDb(customIdb);
  const freshSalt = crypto.getRandomValues(new Uint8Array(16));
  const freshKey = await deriveVaultKey(newPin, freshSalt);
  const nextSession: ActiveVaultSession = { key: freshKey, salt: freshSalt };
  activeSession = nextSession;

  if (idb) {
    const blob = await encryptWithSession(nextSession, snapshot);
    await writeEncryptedBlob(idb, blob);
  }
}

export async function deleteEncryptedHistory(customIdb?: IDBFactory): Promise<void> {
  const idb = resolveIndexedDb(customIdb);
  sessionEpoch += 1;
  activeSession = null;
  if (!idb) return;
  const db = await openHistoryDatabase(idb);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to clear encrypted history.'));
    });
  } finally {
    db.close();
  }
}
