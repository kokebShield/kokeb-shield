// OWNER: Elsa | TASK: B6
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
export function initAutoLock(onLock: () => void, timeoutMs = DEFAULT_TIMEOUT_MS): () => void {
  let timer: number | undefined;
  const reset = () => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(onLock, timeoutMs);
  };
  const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart'];
  events.forEach((event) => window.addEventListener(event, reset, { passive: true }));
  reset();
  return () => {
    if (timer !== undefined) window.clearTimeout(timer);
    events.forEach((event) => window.removeEventListener(event, reset));
  };
}
