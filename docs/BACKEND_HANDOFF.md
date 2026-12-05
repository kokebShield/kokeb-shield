# Safe Path Backend Handoff Guide

**Owner:** Jemmy (Platform & Backend)  
**Scope covered:** Tasks A1–A11 backend API (`backend/`), shared contracts (`packages/shared/`), database migrations & synthetic seed (`backend/src/db/`), golden-path verifier (`scripts/test-api-golden.ts`), and survivor API client shell (`frontend/web/src/lib/api.ts`).

> **Important:** All seeded records and fixtures are **SYNTHETIC ONLY** (`synthetic: true`). Real helpline numbers, organisation names, addresses, medical/legal guidance, and multilingual copy belong to **Sosena** (`packages/content`).

---

## 1. Quick Start (Local Development)

Prerequisites: **Node 20 LTS** (`.nvmrc` specifies `20`), **pnpm 10.34.9** (`corepack enable`), and **Docker**.

1. Copy `.env.example` to `.env`:

   ```bash
   cp .env.example .env
   ```

   > **Port `5432` vs `5434`:** `.env.example` and `docker-compose.yml` default to host port `5432`. If PostgreSQL is already running locally on `5432` (common on Windows), set `POSTGRES_PORT=5434` in `.env` and update the port to `5434` in `DATABASE_URL` and `TEST_DATABASE_URL`.

2. Start Postgres (`postgres:16-alpine`), apply migrations, and seed synthetic data:

   ```bash
   docker compose up -d postgres
   pnpm --filter @safe-path/api exec drizzle-kit migrate
   pnpm seed
   ```

   `pnpm seed` inserts 12 synthetic services (`svc-synth-001` .. `svc-synth-012`), generates fresh random passwords + TOTP secrets for the 6 synthetic staff accounts (`admin@synthetic.local`, `nurse@synthetic.local`, `shelter@synthetic.local`, `legal@synthetic.local`, `counsellor@synthetic.local`, `responder@synthetic.local`), and prints those local dev credentials to stdout once. Re-running `pnpm seed` is idempotent. Never run against `NODE_ENV=production` (`assertSafeSeedEnvironment` throws).

3. Run the API server and test suites:
   ```bash
   pnpm dev:api
   pnpm --filter @safe-path/api test
   pnpm test:api-golden
   ```

---

## 2. Repository & Module Map

- **`packages/shared/`** (`@safe-path/shared`):
  - `src/constants.ts`: `API_BASE_PATH` (`/api/v1`), `API_ROUTES`, `PASSPORT_CODE_ALPHABET`, `PASSPORT_MAX_CIPHERTEXT_BYTES` (`32_768`), `PASSPORT_MAX_CIPHERTEXT_CHARS` (`44_000`), `PASSPORT_IV_LENGTH_BYTES` (`12`), `K_ANON_MIN` (`5`), `STAFF_CSRF_HEADER` (`x-safepath-csrf`), `STAFF_SESSION_COOKIE_NAME` (`sp_staff_session`).
  - `src/schemas/`: Zod v4 schemas for requests, responses, error envelope (`ApiErrorSchema`), and synthetic offline fixtures (`PUBLIC_ROUTE_FIXTURES`).
- **`backend/src/`** (`@safe-path/api`):
  - `app.ts`: `buildApp(env, options)` Fastify v5 + Zod type provider app factory with security plugins (`helmet`, `cors`, `rateLimit`, `cookie`, `errors`, `logger`).
  - `db/schema.ts`: Drizzle schema (`services`, `staff_users`, `sessions`, `passports`, `passport_events`, `referrals`, `audit_log`, `alerts`).
  - `lib/crypto.ts`: `ARGON2ID_OPTIONS` (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`), SHA-256 digests, constant-time hex comparison, AES-256-GCM encryption for TOTP secrets at rest, Ed25519 receipt signing.
  - `lib/codes.ts`: CSPRNG (`crypto.randomInt`) 6-character code generator using `PASSPORT_CODE_ALPHABET` (`23456789ABCDEFGHJKMNPQRSTUVWXYZ` — excludes `0, O, 1, I, L`).
  - `modules/`: `health`, `services`, `passports`, `receipts`, `ai`, `ussd`, `sms`, `alerts`, `staffAuth` (includes SSE `streamRoutes.ts`), `intake`, `referrals`, `capacity`, `gaps`, `audit`.
- **`frontend/web/src/lib/api.ts`**:
  - Typed fetch wrapper (`createApiClient`) with `credentials: 'omit'`, 5s timeout, and fixture fallback on 5xx / offline / `mockMode`. Intentionally **not** imported by the Calc Plus disguise entry bundle.

---

## 3. Security & Data Minimisation Guarantees

1. **Zero-knowledge survivor passports:**
   - The server stores only `ciphertext`, 12-byte base64 `iv`, `scopes`, target `routing` service ID, `status`, SHA-256 `revoke_token_hash`, Argon2id `code_word_hash` (optional), and timestamps.
   - **No decryption key ever touches the API or database.** Pass keys client-side via QR payload or URL `#` fragment.
   - `POST /api/v1/passports/status` uses constant-time comparison and returns a uniform `401` body/status across unknown codes, invalid `revokeToken`, wrong `codeWord`, revoked passports, and expired passports.
   - Revoking (`DELETE /api/v1/passports/:id`) or expiring a passport sets both `ciphertext` and `iv` to `NULL` in Postgres.
2. **Staff auth, MFA, sessions & CSRF:**
   - Staff login requires `email` + `password` (`Argon2id` verification; locks account for `423` after 5 failures; dummy Argon2id check on unknown emails to prevent timing enumeration).
   - Login sets a pre-MFA `sp_staff_session` `httpOnly`, `SameSite=Strict` (`Secure` outside dev/test) cookie holding a random token whose SHA-256 digest is stored in `sessions`.
   - `POST /api/v1/auth/mfa` verifies 6-digit `TOTP` (`otplib`, secret encrypted with AES-256-GCM using `APP_ENCRYPTION_KEY`) and **rotates** the session token. Sessions expire after 30 minutes of inactivity.
   - Every `POST`, `PATCH`, and `DELETE` under `/api/v1/auth/*` and `/api/v1/staff/*` requires both an allowlisted `Origin` (`CORS_ORIGINS`) and `x-safepath-csrf: 1`.
3. **RBAC & k-anonymity:**
   - Clinical/support roles (`nurse`, `shelter_coordinator`, `legal_officer`, `counsellor`) can only redeem/view/update/refer passports routed to their own `service_id` and update their own service capacity.
   - `responder` is restricted to `GET /api/v1/staff/gaps`, SSE alerts, and heartbeat events (zero access to `intake`, `passports`, `referrals`, or `audit`).
   - `admin` is the sole role allowed to read `GET /api/v1/staff/audit` (and audit rows hold event metadata only, never payloads).
   - `GET /api/v1/staff/gaps` suppresses any `(region, serviceType)` cell with count `< K_ANON_MIN` (`5`) (`count: null, suppressed: true`).
4. **Log redaction:**
   - Pino redacts `req.headers`, `req.body`, `req.remoteAddress`, `req.remotePort`, `res.headers`, and any field named `authorization`, `cookie`, `cookies`, `ip`, `remoteAddress`, `name`, `phone`, `location`, `message`, `text`, `ciphertext`, `iv`, `code`, `codeWord`, `revokeToken`, `password`, `secret`, `totp`, or `token`.

---

## 4. Implementation Status Matrix

| Area                                                                                                                                | Status                    | Notes                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Core API (`health`, `services`, `passports`, `receipts`, `staffAuth`, `intake`, `referrals`, `capacity`, `gaps`, `audit`, `stream`) | **Implemented**           | Backed by Postgres + Drizzle migrations; covered by unit, integration, RBAC, and golden-path tests.                                            |
| Directory & Staff Seed (`services`, `staff_users`)                                                                                  | **Synthetic**             | 12 fake services + 6 fake role accounts with `synthetic: true`.                                                                                |
| `POST /api/v1/ai/classify`                                                                                                          | **Stubbed (Route Shell)** | Returns safe disabled fallback when `AI_ENABLED=false`; `@anthropic-ai/sdk` is intentionally not installed.                                    |
| `POST /api/v1/ussd`, `/sms/inbound`, `/alerts`                                                                                      | **Simulated**             | Mock responses (`simulated: true`); alerts store coarse region + kind only and notify opted-in responders over SSE without automatic dispatch. |
| `scripts/check-palette.ts`, `scripts/check-disguise-bundle.ts`                                                                      | **Scaffolding Stubs**     | Placeholder scripts in the repo root; Calc Plus bundle leak verification was run directly against `frontend/web/dist`.                         |

---

## 5. Teammate Integration Contracts

- **Elsa (Crypto / Vault / Quick Exit):**
  - Encrypt survivor payload in the browser using WebCrypto `AES-GCM` (`256`-bit key, random `12`-byte IV). Keep `ciphertext <= 32,768` bytes decoded (`44,000` base64 chars).
  - Embed the exported decryption key strictly in the client-side URL `#` fragment or QR payload — never send it in any HTTP header, query param, or body.
  - Only import `frontend/web/src/lib/api.ts` behind the unlocked vault/pathway boundary (lazy route chunk) so the Calc Plus entry chunk stays clean.
- **Sosena (Content / NLP / Safe AI):**
  - Implement classifier logic in `packages/nlp` and pass an `LlmProvider` via `BuildAppOptions.llmProvider` (`backend/src/lib/llm/provider.ts`) when ready.
  - Keep `AI_ENABLED=false` as the safe default so no outbound network calls happen unless explicitly enabled with user opt-in.
- **Sosi (Survivor UI & Institution Portal):**
  - Survivor client (`frontend/web`) uses `createApiClient` (`credentials: 'omit'`).
  - Institution portal (`frontend/portal`) must pass `credentials: 'include'` and include `x-safepath-csrf: 1` on every `POST`/`PATCH`/`DELETE` to `/api/v1/auth/*` and `/api/v1/staff/*`.
  - Use `EventSource` with `withCredentials: true` on `GET /api/v1/staff/stream` for real-time `referral.created`, `alert.created`, `passport.updated`, and `heartbeat` events.
