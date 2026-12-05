# Cycle Care / Safe Path Web Client (`@safe-path/web`)

## Overview

- **Disguise Entry:** Opens as **Cycle Care**, a Gregorian & 13-month Ethiopian period and cycle tracker.
- **Dual-PIN Access (`src/lib/pinCrypto.ts`):**
  - First-run setup requires selecting a language and setting two distinct 4–6 digit passcodes (rejecting repeated digits like `1111` or sequences like `1234`):
    1. **Protected Passcode (Safe PIN):** Opens the private **Safe Path** support area (`Help Chat`, `Care (72h)`, `Support`, `More`).
    2. **Diary Passcode (Face / Duress PIN):** Opens a harmless **My Diary** writing page (`src/disguise/DiaryDecoy.tsx`).
  - Both PINs are hashed in the browser with Web Crypto **PBKDF2-SHA256** (150,000 iterations, random 16-byte salt per PIN). Plain PINs are never stored in `localStorage`.
  - Every unlock attempt evaluates both hashes in parallel using a constant-time byte comparison (`constantTimeEqual`) and normalized delay.
- **No Automatic Alerts:** The app never sends alerts, calls, or background reports automatically.

## Known Limits

- **Physical observation & shared knowledge:** Does not help if an abuser knows how the app works or watches her type or tap her passcode.
- **Device & browser traces:** Quick exit or opening the diary decoy returns/switches the view, **but does not erase phone/browser history, OS records, or keyboard caches**.

## 60-Second Demo Script

1. Open the app (`pnpm dev` → `http://localhost:5173`). On first run, choose a language, enter a **Protected Passcode** (e.g. `2580`, confirmed), and a **Diary Passcode** (e.g. `7391`, confirmed).
2. On the **Cycle Care** calendar, tap days `2`, `5`, `8`, `10` (day 10 = `0`) or type `2580` on your keyboard → opens the **Safe Path** protected area (starts with the 72h timing check and **Help Chat**).
3. Click **Exit** (or press `Esc`) to return immediately to the calendar.
4. On the calendar, tap days `7`, `3`, `9`, `1` (or type `7391`) → opens the harmless **My Diary** decoy page where notes can be written and saved locally.
5. Re-enter with the Protected Passcode and open **More → Reset PINs and settings** to clear both PIN hashes and re-run setup.

## Picture-Only Low-Literacy Mode & Voice Prompts

- **Picture Mode (`src/app/picture/PictureModeView.tsx`):** Toggle with the **Picture mode** eye icon in the protected header or view full-text voice cards under **More → Voice & support cards**. Shows 6 large icon choices and step-by-step guidance. Language choice (`am`, `om`, `ti`, `en`) lives in React memory only.
- **Voice Prompt Player (`src/app/components/AudioPlayer.tsx`):** Zero autoplay, low-volume warning, `0.75x`/`1x` speed toggle, expandable transcript, automatic pause when switching tabs (`visibilitychange`), and immediate stop on unmount/Quick Exit.
- **Offline Mock Mode (`VITE_MOCK_MODE`):** Set `VITE_MOCK_MODE=true` in `.env` (see root `.env.example`) to load `@safe-path/content` static JSON directly without running the backend server. Ensure `CORS_ORIGINS` includes your frontend URL when running with `backend/`.
- **Adding Voice Recordings:** Place native speaker MP3 files in `backend/public/audio/<lang>/<cardId>_<lang>.mp3` and update `packages/content/audio-manifest.json` (`reviewStatus: "reviewed"` once verified). Run `pnpm audio:placeholders` for silent demo tracks, `pnpm check:audio` to validate JSON + audio paths, and `pnpm smoke:picture` for an end-to-end API smoke test.

### What is Real vs. Draft vs. Mocked

- **Real / Verified Static Guidance:** Verified Ethiopian emergency numbers (`7711` National GBV Helpline, EWLA `+251 11 550 8394`, Police `991`), PBKDF2 dual-PIN hashing, Fastify API routes (`/api/v1/picture-options`, `/api/v1/cards`, `/api/v1/audio/...`), and offline Service Worker caching (`public/sw.js`).
- **Draft Content:** Non-English (`am`, `om`, `ti`) translations and audio manifest transcripts are seeded as `"draft"` placeholders pending native-speaker review and recording.
- **Simulated / Placeholder Audio:** `pnpm audio:placeholders` generates tiny silent valid MP3 frames so audio controls and caching work end-to-end before studio recordings arrive.
