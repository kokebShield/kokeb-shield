# Demo Script — Safe Path (Picture Mode & Voice Prompts)

## Pre-demo Setup

1. Ensure dependencies, workspace build, and placeholder audio files are generated:
   ```bash
   pnpm install
   pnpm audio:placeholders
   pnpm -r build
   ```
2. Start only the web client in offline mock mode (`VITE_MOCK_MODE=true`), or start web + API together:
   ```bash
   # Web + Backend API
   pnpm dev:web
   pnpm dev:api
   ```

## 60-Second Picture Mode & Voice Prompt Walkthrough

1. **Disguised Calendar Entry:** Open `http://localhost:5173` (Cycles disguise: `Cycle Care`). Unlock with your Safe Passcode (`2580`) by tapping calendar days `2`, `5`, `8`, `10` (day 10 = `0`) or typing on your keyboard.
2. **Switch to Picture Mode (Low-Literacy):** Tap **Picture mode** (eye icon) in the top bar. Notice:
   - Only 6 large visual options appear (`I'm in danger now`, `I need a doctor`, `I need legal help`, `I need a safe place`, `I need money or transport`, `I want to talk to someone`).
   - Language switcher (`am`, `om`, `ti`, `en`) stays strictly in React memory (`useState`) — never persisted to cookies or `localStorage`.
3. **Open a Card & Play Voice Prompt:** Tap **I need a doctor**.
   - Audio **never autoplays**; a clear reminder (`Keep volume low: Sound may be heard by others nearby.`) appears above controls (`Play`, `Replay`, `0.75x`/`1x`, `Transcript`).
   - Draft non-English translations/recordings display `draft translation` / `draft recording`.
   - Verified Ethiopia numbers (`7711`, EWLA `+251 11 550 8394`, Police `991`) come strictly from static JSON (`packages/content/picture-cards.json`).
4. **Offline & Missing-Audio Resilience:** Switch browser network to Offline in DevTools or open a card without an MP3: Service Worker serves cached content offline and `AudioPlayer` immediately shows the readable transcript fallback.
5. **Quick Exit:** Click **Exit** (top-right corner on every screen) — any active playback stops immediately and the browser returns cleanly to the **Cycle Care** calendar. _(Note: Quick Exit does not erase browser history or OS logs.)_
