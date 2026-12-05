// OWNER: Elsa | TASK: B4 / B5
export function PrivacyNotice() {
  return (
    <section aria-labelledby="privacy-title">
      <h2 id="privacy-title">Privacy and device limits</h2>
      <p>
        Safe Path does not need an account, GPS, analytics or a phone number for this demo. Optional
        records stay on this device and are encrypted before storage.
      </p>
      <p>
        Exit returns to the calculator. On phones, a deliberate shake also exits. Neither action can
        erase browser history, operating-system records, notifications, keyboard caches, network
        logs or spyware traces.
      </p>
    </section>
  );
}
