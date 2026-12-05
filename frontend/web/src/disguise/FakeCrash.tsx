// OWNER: Elsa & Sosi | TASK: B2 / C2

export default function FakeCrash() {
  return (
    <main aria-labelledby="crash-title">
      <h1 id="crash-title">Calc Plus is not responding</h1>
      <p>Try again in a moment.</p>
      <button onClick={() => window.location.reload()}>Reload</button>
    </main>
  );
}
