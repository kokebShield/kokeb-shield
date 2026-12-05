// OWNER: Elsa | TASK: B6
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;
const LOCKOUT_STORAGE_KEY = 'cycle_lockout_state';

let memoryFailedAttempts = 0;
let memoryLockedUntil = 0;

function readState(): { failedAttempts: number; lockedUntil: number } {
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: memoryFailedAttempts, lockedUntil: memoryLockedUntil };
    const parsed = JSON.parse(raw) as { failedAttempts?: unknown; lockedUntil?: unknown };
    return {
      failedAttempts:
        typeof parsed.failedAttempts === 'number' && parsed.failedAttempts >= 0
          ? parsed.failedAttempts
          : 0,
      lockedUntil:
        typeof parsed.lockedUntil === 'number' && parsed.lockedUntil >= 0 ? parsed.lockedUntil : 0,
    };
  } catch {
    return { failedAttempts: memoryFailedAttempts, lockedUntil: memoryLockedUntil };
  }
}

function writeState(failedAttempts: number, lockedUntil: number): void {
  memoryFailedAttempts = failedAttempts;
  memoryLockedUntil = lockedUntil;
  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify({ failedAttempts, lockedUntil }));
  } catch {
    /* ignore storage limits */
  }
}

export function isLocked(now = Date.now()): boolean {
  return readState().lockedUntil > now;
}

export function remainingLockoutMs(now = Date.now()): number {
  return Math.max(0, readState().lockedUntil - now);
}

export function recordFailedAttempt(now = Date.now()): {
  locked: boolean;
  attemptsRemaining: number;
} {
  const state = readState();
  if (state.lockedUntil > now) return { locked: true, attemptsRemaining: 0 };
  const nextAttempts = state.failedAttempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    writeState(0, now + LOCKOUT_MS);
    return { locked: true, attemptsRemaining: 0 };
  }
  writeState(nextAttempts, 0);
  return { locked: false, attemptsRemaining: MAX_ATTEMPTS - nextAttempts };
}

export function resetLockout(): void {
  memoryFailedAttempts = 0;
  memoryLockedUntil = 0;
  try {
    localStorage.removeItem(LOCKOUT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
