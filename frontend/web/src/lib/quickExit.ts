// OWNER: Elsa | TASK: B3
export function quickExit(): void {
  window.location.replace(window.location.origin + window.location.pathname);
}

export function initShakeToExit(onExit: () => void, threshold = 18): () => void {
  let last = { x: 0, y: 0, z: 0 };
  let lastExit = 0;
  const handleMotion = (event: DeviceMotionEvent) => {
    const acceleration = event.accelerationIncludingGravity;
    if (!acceleration) return;
    const x = acceleration.x ?? 0;
    const y = acceleration.y ?? 0;
    const z = acceleration.z ?? 0;
    const delta = Math.abs(x - last.x) + Math.abs(y - last.y) + Math.abs(z - last.z);
    last = { x, y, z };
    if (delta >= threshold && Date.now() - lastExit > 1500) {
      lastExit = Date.now();
      onExit();
    }
  };
  window.addEventListener('devicemotion', handleMotion, { passive: true });
  return () => window.removeEventListener('devicemotion', handleMotion);
}
