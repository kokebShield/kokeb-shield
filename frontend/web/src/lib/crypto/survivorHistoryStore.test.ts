import { describe, expect, it } from 'vitest';
import {
  createEmptyHistorySnapshot,
  lockSurvivorHistorySession,
  saveSurvivorHistory,
  unlockSurvivorHistory,
} from './survivorHistoryStore.js';
import { decryptVaultRecord, deriveVaultKey, encryptVaultRecord } from './vault.js';

function makeMockIdb() {
  const store = new Map<string, unknown>();
  const makeReq = <T>(fn: () => T) => {
    const req: Record<string, unknown> = {
      result: undefined as T | undefined,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };
    setTimeout(() => {
      req.result = fn();
      if (typeof req.onupgradeneeded === 'function') (req.onupgradeneeded as () => void)();
      if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
    }, 0);
    return req;
  };
  return {
    idb: {
      open: () =>
        makeReq(() => ({
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => undefined,
          transaction: () => ({
            objectStore: () => ({
              get: (k: IDBValidKey) => makeReq(() => store.get(String(k))),
              put: (v: unknown, k: IDBValidKey) =>
                makeReq(() => {
                  store.set(String(k), v);
                  return k;
                }),
              delete: (k: IDBValidKey) => makeReq(() => void store.delete(String(k))),
            }),
          }),
        })) as unknown as IDBOpenDBRequest,
    } as unknown as IDBFactory,
    store,
  };
}

describe('vault & survivorHistoryStore crypto', () => {
  it('round-trips deriveVaultKey + encryptVaultRecord + decryptVaultRecord across Array.from serialization', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveVaultKey('2580', salt);
    const enc = await encryptVaultRecord(key, { hello: 'world' });

    const serialized = {
      salt: Array.from(salt),
      iv: Array.from(enc.iv),
      ciphertext: Array.from(new Uint8Array(enc.ciphertext)),
    };

    const salt2 = new Uint8Array(serialized.salt);
    const iv2 = new Uint8Array(serialized.iv);
    const cipherBuf = new ArrayBuffer(serialized.ciphertext.length);
    new Uint8Array(cipherBuf).set(serialized.ciphertext);

    const key2 = await deriveVaultKey('2580', salt2);
    const dec = await decryptVaultRecord(key2, iv2, cipherBuf);
    expect(dec).toEqual({ hello: 'world' });
  });

  it('unlocks, saves, locks, rejects wrong PIN, and unlocks again via mock IDB', async () => {
    const { idb } = makeMockIdb();
    const first = await unlockSurvivorHistory('2580', idb);
    expect(first.existed).toBe(false);

    const next = createEmptyHistorySnapshot(true);
    next.userMessages = ['hi'];
    await saveSurvivorHistory(next, idb);

    lockSurvivorHistorySession();
    await expect(unlockSurvivorHistory('7391', idb)).rejects.toThrow(/Incorrect passcode/i);

    const second = await unlockSurvivorHistory('2580', idb);
    expect(second.existed).toBe(true);
    expect(second.snapshot.userMessages).toEqual(['hi']);
  });
});
