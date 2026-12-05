# Kokeb (ኮከብ) — Privacy-First GBV Support & Referral Platform (Ethiopia)

**Kokeb (ኮከብ)** _(formerly prototyped as Safe Path)_ is a survivor-centered, privacy-first support, triage, and institutional referral web platform built for the **BRUH-Enat Women's Tech Innovation Hackathon 2026 (Ethiopia)**. Publicly disguised as a dual Gregorian + 13-month Ethiopian period/cycle calendar (**Kokeb (ኮከብ)** with the forest-green constellation-star logo), the protected support workspace opens only when the user enters her private passcode, while a separate face/duress passcode opens a harmless personal diary (**My Diary**).

> **Important Prototype Disclaimer:** Kokeb uses synthetic institutional fixtures alongside curated Ethiopian public support directories (`7711`, EWLA `+251 11 550 8394`, Police `991`). It never sends automatic alerts, notifications, or GPS telemetry without explicit user action, and it is not a replacement for emergency dispatch, medical care, or legal counsel.

---

## Table of Contents

1. [Every Feature in Detail](#every-feature-in-detail)
2. [Repository & Architecture Map](#repository--architecture-map)
3. [Quick Start (Local Development)](#quick-start-local-development)
4. [Environment Variables Reference](#environment-variables-reference)
5. [Multilingual Translation & Voice Prompt Pipeline](#multilingual-translation--voice-prompt-pipeline)
6. [Security, Privacy & Known Limitations](#security-privacy--known-limitations)
7. [Scripts & Verification Commands](#scripts--verification-commands)

---

## Every Feature in Detail

### 1. Why Disguised Calendar + Real Functional Diary? (`frontend/web/src/disguise`)

Shared devices, abusive monitoring, and coerced inspections are central threats in Ethiopia. Simply locking a support app behind a normal password screen can raise suspicion or escalate danger if a survivor is forced to unlock her phone. Kokeb solves this with **two plausible layers**:

- **Why the Disguised Period Calendar (`EthCalendar/CycleApp.tsx`):**
  - The entry screen presents **Cycle Care**, a believable Gregorian + 13-month Ethiopian period & wellness calendar (`ethiopic.ts` conversion), cycle ring insights, and daily mood/symptom logging.
  - Because `Partner Portal` is **removed from the calendar screen** (available on initial setup or standalone portal deployment), someone glancing at or casually browsing the calendar sees zero trace of a support platform.
  - Calendar day buttons `1–9` (`day 10 = 0`) OR direct keyboard number entry (`0–9`, `Backspace`) silently collect the 4–6 digit passcode without exposing a suspicious keypad UI.
- **Why the Functional Personal Diary (`src/disguise/DiaryDecoy.tsx`):**
  - During setup, the survivor configures a **Diary passcode — face password** alongside her separate **Protected passcode**.
  - If coerced into unlocking the app, entering her **Diary passcode** opens **My Diary** — a complete, realistic personal journaling web app where she can write, edit, favorite, tag, search, and filter entries by mood (`cycle_diary_entries_v1` in `localStorage`).
  - Because entries truly persist and behave like a real personal diary, an inspector checking past notes sees authentic everyday reflections—while cryptographically remaining **100% isolated** from encrypted protected records.
- **Zero-Plaintext Dual-PIN Verification (`src/lib/pinCrypto.ts`):**
  - Both PINs are hashed with Web Crypto **PBKDF2-SHA256** (150,000 iterations, random 16-byte salt per PIN) and checked in constant time (`constantTimeEqual`) with matched timing.

### 2. Persistent Anonymous Survivor History (`lib/crypto/survivorHistoryStore.ts` & `vault.ts`)

Survivors often need more than one visit to chat, review 72-hour guidance, track reminders, or follow up on a referral—without creating accounts, emails, phone numbers, or cloud profiles:

- **Encrypted IndexedDB Storage (`cycle_local_store`):** When enabled and approved by the survivor (`Save approved chat (encrypted)`), chat messages, generated reports, Private Vault notes (`VaultPage.tsx`), Care 72h progress (`hoursElapsed`, wash checklist, local reminders in `CarePage.tsx`), and created Tell-Once Passports (`PassportPage.tsx`) are encrypted client-side with **AES-256-GCM** using a key derived from her **Protected PIN** (`deriveVaultKey` via PBKDF2-SHA256, 600,000 iterations) and saved in browser IndexedDB under a neutral store name.
- **Quick Exit Locks Without Deleting History:** Pressing `Exit`, pressing `Esc`, shake-to-exit, or hitting the 5-minute auto-lock immediately wipes the active key & session PIN from memory and returns to the calendar **without erasing IndexedDB records**.
- **Automatic Restore & Diary PIN Isolation:** Re-entering the **Protected PIN** derives the AES key, decrypts IndexedDB locally, and restores previous chat, notes, care progress, and referrals across Quick Exit and browser reloads. Entering the **Diary PIN** never opens the encrypted store and cannot pass AES-GCM authentication. Changing the Protected PIN in **More tools** automatically re-keys the IndexedDB snapshot.
- **Zero Cloud Sync of Private History:** Conversation logs, notes, and care checklists never leave the device. Dedicated full-wipe controls (`More -> Privacy & clear data -> Delete local data` or `Reset PINs and settings`) explicitly delete IndexedDB (`cycle_local_store`) and storage when desired.

### 3. AI Help Chat, Location & Ethiopian Nearest Center (`frontend/web/src/app/helper/HelperPage.tsx`)

- **Immediate 72-Hour Timing Gate:** Upon unlocking the protected space, an optional timing modal checks whether an incident occurred within 72 hours (`No — within 72 hours`, `Yes — more than 72 hours`, or `Skip for now`) to prioritize emergency PEP & medical guidance without blocking access.
- **Ethiopia-Contextual Conversational AI (`@safe-path/nlp`):**
  - Understands both English and Amharic (`Ge'ez` script) locally on-device with natural, calm, non-judgmental responses and quick starter chips.
  - Recognizes urgent safety risks, 72-hour medical needs, and digital stalking/account compromise, plus browser voice input preview/edit/send (`asr.ts`) and explicit-tap TTS playback (`tts.ts`).
- **Privacy-Preserving Location & Nearest Center Detection (`data/ethiopiaSupport.ts`):**
  - Uses timezone fallback (`Africa/Addis_Ababa`) by default and explicit opt-in approximate city detection (`Use approximate city (optional)`) on user action to highlight the **nearest Ethiopian One-Stop Center and callable helpline** (e.g., _Hawassa University Hospital_, _Adama Hospital Medical College_, _Felege Hiwot & Tibebe Ghion_, _Gandhi Memorial Hospital_, _KMG Ethiopia_) in the sidebar and structured report.
- **Confidential Report Preparation & One-Click Passport Handoff:**
  - Prepares a structured confidential summary (`date`, `timing`, `location`, `needs`, `nearest Ethiopian contacts`) that can be copied, downloaded (`.txt`), or handed off into an encrypted **Tell-Once Passport**.

### 4. Guided Care (72-Hour Emergency Guide) (`frontend/web/src/app/care/CarePage.tsx`)

- **Action-First 72h Layout:** Presents calm, scannable checklists prioritized by medical urgency:
  1. **Before you wash** (evidence & comfort guidance without pressure)
  2. **Within 72 hours** (HIV PEP window & emergency medical prophylaxis)
  3. **Within 120 hours** (emergency contraception & STI prevention)
  4. **At the One-Stop Center** (what to expect, free confidential exam without police-first mandate)
- **Interactive Local Checklist & Encrypted Progress:** Elapsed hours slider, wash checklist progress, and disguised health-style reminders sync automatically into the survivor's encrypted IndexedDB history.

### 5. Ethiopia Support & One-Stop Centers Directory (`frontend/web/src/app/directory/DirectoryPage.tsx`)

- Lists verified national helplines (`7711` EWLA National Toll-Free Helpline, Ministry of Women & Social Affairs `+251 11 552 8394`, Police `991`), hospital One-Stop Centers across Ethiopia (_Gandhi Memorial_, _Menelik II_, _Tirunesh Beijing_, _Adama_, _Hawassa_, _Bahir Dar_), and women/girls support organizations (_AWSAD_, _OPRIFS_, _FGAE_, _KMG Ethiopia_, _EWLA Legal Aid_, _Setaweet_).
- Automatically sorts the **nearest One-Stop Center** to the top with a **`Nearest to <City>`** badge.
- Supports category pills (`All in Ethiopia`, `One-Stop Centers`, `Girls & Women Support`, `Toll-Free & Helplines`), regional filter dropdown, live API capacity sync badges (`LIVE CAPACITY SYNCED` / `OFFLINE FALLBACK`), direct `tel:` links, Amharic details expanders, and **`Send encrypted report →`** passport handoff.

### 6. Rights of Women in Ethiopia & Digital Safety (`packages/content/women-rights-ethiopia.json`, `rights/RightsPage.tsx`)

- **Situation Finder (`S1–S8`) & Searchable Rights (`R01–R49`):** Browse rights tailored to real situations (physical harm, leaving marriage, money/property/land, pregnancy at work, online abuse, early/forced marriage, legal arrest, basic constitutional rights) or search across all 49 rights across **English (`en`)**, **አማርኛ (`am`)**, **Afaan Oromoo (`om`)**, and **ትግርኛ (`ti`)**.
- **Cited Ethiopian Laws & Honest Gaps (`G1–G6`):** Links each right to exact statutory sources (FDRE Constitution, Revised Family Code Proc. 213/2000, Criminal Code 2004, Labour Proc. 1156/2019, Rural Land Proclamations, Hate Speech Proc. 1185/2020, Data Protection Proc. 1321/2024, Computer Crime Proc. 958/2016) alongside explicit known legal gaps (`G1–G6`) so the app never over-promises or gives legal rulings.
- **Myth vs. Fact (`M1–M5`), Safety Tips (`T1–T4`) & Next Steps (`N1–N5`):** Includes shareable Myth/Fact clarify cards, draft-translation disclosures, direct calls (`7711`, `991`), and phone safety cards.

### 7. Multilingual Card Content & Voice Audio Tooling (`packages/content`, `scripts/`)

- **Draft Translations & Pronunciation Map (`packages/content/`):**
  - Seeded static JSON content (`picture-cards.json`, `picture-options.json`, `audio-manifest.json`, `pronunciation.json`, `women-rights-ethiopia.json`) including Stage 1 plain Amharic drafts for priority cards (`card-danger-now`, `card-need-doctor`, `card-legal-help`, `card-safe-place`) preserving exact numbers (`7711`, `+251 11 550 8394`, `991`).
  - Segment voice generator (`scripts/generate-audio.ts`) with digit-by-digit phone pronunciation expansion and validator (`npm run audio:check`). _(Picture Mode toggle is omitted from the active web header to keep primary navigation focused on Help Chat, Care 72h, Support, and More.)_

### 8. Tell-Once Encrypted Passport, Private Vault & Security Tools (`frontend/web/src/app`)

- **Tell-Once Passport (`passport/PassportPage.tsx` & `lib/crypto/passportCrypto.ts`):**
  - Encrypts a survivor's report client-side with Web Crypto AES-256-GCM before upload (`POST /api/v1/passports`); the decryption key stays strictly inside the URL fragment (`#k=...`) or 6-char `CODE#KEY` handoff string—never sent to the backend.
  - Supports real-time encrypted two-way messaging between survivor and receiving organization and restores created codes inside encrypted IndexedDB history.
- **Private Encrypted Record Vault (`vault/VaultPage.tsx`):** Generates SHA-256 local evidence timestamps + optional Ed25519 receipt stamps and stores private incident notes inside the encrypted IndexedDB history vault.
- **More Tools Settings (`app/index.tsx`):** Unified Settings panel for switching UI language, re-keying the Protected PIN, managing encrypted IndexedDB saving consent, toggling Light/Night theme, opening **Rights & Ethiopia women's laws**, or performing a confirmed **Reset PINs and settings** / **Delete local data**.

### 9. Offline PWA & Production API URL (`public/sw.js`, `lib/api.ts`)

- **Service Worker (`frontend/web/public/sw.js`):** Caches the app shell and static offline assets cleanly (`Kokeb` manifest).
- **Configurable API Origin (`VITE_API_BASE_URL` & `VITE_MOCK_MODE`):** Supports connecting web & portal frontends cleanly to deployed Fastify backends or offline fallback mode.

### 10. Kokeb Partner Portal — 3 Role Dashboards (`frontend/portal` & `frontend/web/src/org/mountOrg.tsx`)

- Accessible standalone (`pnpm dev:portal` on port `5174`) or from the initial setup screen (`Partner Portal`). Removed from the daily Calendar screen for stronger discretion.
- **Login-Only Entry (`auth/Login.tsx`):** Clean login box with show/hide password eye toggle and Copy/Use controls for the 3 demo roles, with complete synthetic demo fallbacks across **Intake**, **Referrals**, **Capacity**, **Gaps (k-anonymity)**, **Alerts**, **Audit Logs**, **Admin**, and **Volunteer Consultant** routes so zero API errors occur in offline demo mode:
  - **Admin (`admin@kokeb.demo` / `Admin1234!`):** Opens **Admin Dashboard** (`admin/AdminDesk.tsx`) to create and manage **both Organizations and Volunteer Consultants**, inspect coarse Alerts/Gaps/Audit logs, and verify centers.
  - **Organization (`org@kokeb.demo` / `Org12345!`):** Opens **Organization Dashboard** (`intake/Intake.tsx`, `referrals/Referrals.tsx`, `capacity/Capacity.tsx`) plus **`ManageConsultants`** (`consultant/ManageConsultants.tsx`) to create and pause/activate **Volunteer Consultants** for their center.
  - **Volunteer Consultant (`volunteer@kokeb.demo` / `Vol12345!`):** Opens **Volunteer Consultant Dashboard** (`consultant/ConsultantDesk.tsx`) with assigned support sessions, availability toggles, private session notes, and warm Ethiopian helpline links (`7711`, EWLA `+251 11 550 8394`).

### 11. Backend APIs (`backend/` + `referral_backend/`)

- **Fastify API Server (`backend/src`, `/api/v1`):**
  - Type-safe Fastify + Zod + Drizzle ORM + PostgreSQL 16 (`SilentRequestLogController` disables request body and IP logging).
  - Modules for `health`, `services`, `passports` (encrypted payloads & two-way messages), `referrals`, `intake`, `alerts`, `gaps`, `receipts` (Ed25519 signed), `staffAuth` (argon2/scrypt + TOTP + RBAC), `admin`, `audit`, `ai`, `ussd`/`sms`, and `pictureAudio` (`GET /picture-options`, `/cards`, `/cards/:id`, `/audio/manifest`, streaming `/audio/:lang/:file` with 7-day `Cache-Control`).
- **Django / DRF Anonymous Referral Tracker Demo (`referral_backend/`):**
  - Standalone Python/DRF prototype for anonymous 24h expiring referral codes (`secrets`-generated 8-char unambiguous alphabet, whitelisted `consented_fields`, forward-only status transitions `PENDING -> RECEIVED -> ACCEPTED -> APPOINTMENT_SET`, indistinguishable 404s, throttling, IP/body zero-logging, OpenAPI `schema.yaml`).

---

## Repository & Architecture Map

| Path               | Purpose                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/web`     | Disguised `Cycle Care` PWA + lazy-loaded protected support app + embedded org portal launcher                                         |
| `frontend/portal`  | Institutional Organization Portal (can run standalone or embedded inside `frontend/web`)                                              |
| `backend`          | Fastify TypeScript API server (`/api/v1`), PostgreSQL/Drizzle schema, static MP3 streaming                                            |
| `packages/shared`  | Shared Zod schemas (`PictureCardSchema`, `PassportSchema`, `StaffSchema`, etc.), enums, constants                                     |
| `packages/nlp`     | On-device & server English/Amharic classification, crisis detection, and PII redaction                                                |
| `packages/content` | Curated JSON content (`picture-cards.json`, `picture-options.json`, `audio-manifest.json`, `pronunciation.json`)                      |
| `packages/ui`      | Design tokens (`tokens.css`), Tailwind preset, accessible UI primitives                                                               |
| `scripts/`         | Audio generator (`generate-audio.ts`), validator (`audio:check`), disguise/palette build guards                                       |
| `referral_backend` | Standalone Django REST Framework anonymous referral-outcome tracker demo                                                              |
| `docs/`            | `DEMO_SCRIPT.md`, `TRANSLATION_AND_AUDIO.md`, `translation-review-sheet.csv`, `audio-script-sheet.csv`, `SETUP.md`, `THREAT_MODEL.md` |

---

## Quick Start (Local Development)

### Prerequisites

- **Node.js 20+ LTS** (`.nvmrc`)
- **pnpm 10** (`corepack enable`)
- **Docker** (optional — only needed for PostgreSQL when running full `backend` persistence; `frontend/web` works standalone in offline/mock mode)

### 1. Fast Mock-Mode Web Preview (Zero Backend Required)

```bash
corepack enable
pnpm install
pnpm audio:placeholders   # or TTS_PROVIDER=mock npx tsx scripts/generate-audio.ts
pnpm -r build
VITE_MOCK_MODE=true pnpm dev
```

Open `http://localhost:5173`. First-run setup creates your **Protected Passcode** and **Diary Passcode**.

### 2. Full Stack (Web + Organization Portal + Fastify API + Postgres)

```bash
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
docker compose up -d postgres
pnpm seed
pnpm dev:all
```

- Disguised Survivor App & Embedded Org Portal: `http://localhost:5173`
- Standalone Organization Portal: `http://localhost:5174`
- Fastify API Health Check: `http://127.0.0.1:3001/api/v1/health`

---

## Environment Variables Reference

See [.env.example](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/.env.example) for placeholders (never commit `.env` or real API keys):

| Variable                | Default / Purpose                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`     | Optional external Fastify API origin for deployed web/portal frontends                      |
| `VITE_MOCK_MODE`        | `true` serves static content offline with zero backend calls                                |
| `PORT` / `CORS_ORIGINS` | Fastify API port (`3001`) and allowed frontend origins                                      |
| `DATABASE_URL`          | PostgreSQL connection string for Drizzle ORM                                                |
| `APP_ENCRYPTION_KEY`    | 32-byte base64 AES key for TOTP secrets at rest                                             |
| `RECEIPT_PRIVATE_KEY`   | Optional Ed25519 key for signed receipts                                                    |
| `AI_ENABLED`            | Optional server classification toggle (`false` by default)                                  |
| `TTS_PROVIDER`          | Voice generator adapter: `mock` (beep MP3s), `manual` (script CSV/MD), or external HTTP TTS |
| `TTS_API_KEY`           | Secret API key read from env for live TTS generation (optional)                             |
| `TTS_BASE_URL`          | Custom TTS HTTP endpoint read from env (no endpoints hardcoded in repo)                     |

---

## Multilingual Translation & Voice Prompt Pipeline

See [docs/TRANSLATION_AND_AUDIO.md](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/docs/TRANSLATION_AND_AUDIO.md) for full details:

- Every card segment (`title`, `summary`, `step-*`, `closing`) is tracked in `docs/translation-review-sheet.csv`.
- Priority safety cards (`card-danger-now`, `card-need-doctor`, `card-legal-help`, `card-safe-place`, `card-hotlines`) preserve exact numbers: **7711**, **EWLA +251 11 550 8394**, **Police 991**.
- Phone numbers are expanded digit-by-digit before TTS using [packages/content/pronunciation.json](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/packages/content/pronunciation.json).
- Machine translations and TTS clips always remain marked `"draft"` until a native speaker signs off in `docs/translation-review-sheet.csv` and updates `reviewStatus` to `"reviewed"`.

---

## Security, Privacy & Known Limitations

- **Threat Model Constraints:** Disguised passcodes and Quick Exit do not protect against shoulder-surfing, forced unlock when an abuser already knows the mechanism, or OS/browser history logs.
- **Zero-Body / Zero-IP API Logging:** `SilentRequestLogController` omits request bodies and client IPs from logs across Fastify endpoints.
- **Disguise Bundle Isolation:** `pnpm check:disguise` enforces that the neutral initial JS bundle contains zero GBV terminology; protected support UI loads lazily only after Safe PIN verification.
- **No Unreviewed Clinical/Legal AI Fabrication:** Emergency phone numbers (`7711`, `+251 11 550 8394`, `991`), 72h medical steps, and Picture Mode cards come strictly from static JSON files.

---

## Scripts & Verification Commands

| Command                           | Action                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev` / `pnpm dev:all`       | Start web app, or web + portal + API together                                 |
| `pnpm build`                      | Build all workspace packages and frontend/backend bundles                     |
| `pnpm typecheck`                  | Strict TypeScript check across all workspaces and scripts                     |
| `pnpm test`                       | Run Vitest suites (`web`, `portal`, `backend`, `nlp`, `shared`)               |
| `pnpm lint` / `pnpm format:check` | ESLint security & style checks + Prettier check                               |
| `pnpm check:palette`              | Guard against off-palette/prohibited colors                                   |
| `pnpm check:disguise`             | Guard that disguised entry bundle exposes zero protected terms                |
| `pnpm audio:generate`             | Generate segment MP3s + `docs/audio-script-sheet.*` + `audio-manifest.json`   |
| `npm run audio:check`             | Audit all expected audio files for missing, empty, silent, or oversized clips |
| `pnpm smoke:picture`              | Smoke-check picture options -> doctor card -> audio/transcript fallback       |
