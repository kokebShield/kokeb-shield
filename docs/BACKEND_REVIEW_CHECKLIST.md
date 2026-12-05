# Backend Audit & Review Checklist

Use this checklist before merging backend PRs or moving beyond synthetic hackathon demos.

## 1. Security & Secrets

- [ ] **No secrets in git history or working tree:** `gitleaks` passes against repo history using `.gitleaks.toml` (only exact `.env.example` placeholder values allowlisted).
- [ ] **No unapproved or unpinned dependencies:** All package versions in `backend/package.json` and `packages/shared/package.json` are exact pins (no `^` or `~`).
- [ ] **Supply chain advisories:** `pnpm audit --audit-level high` reports zero high/critical vulnerabilities (and transitive `esbuild` override `0.25.12` resolves the moderate `drizzle-kit` advisory).
- [ ] **Pino log redaction verified:** Request bodies, headers, cookies, IPs, `ciphertext`, `iv`, `code`, `codeWord`, `revokeToken`, `password`, and `totp` never appear in logs (`src/test/securityAudit.test.ts`).
- [ ] **No console leaks in app code:** No `console.log` printing request inputs, credentials, or survivor payloads under `backend/src/`.

## 2. Zero-Knowledge Passports

- [ ] **Unambiguous alphabet & CSPRNG:** `PASSPORT_CODE_ALPHABET` excludes `0, O, 1, I, L`; generation uses `crypto.randomInt`.
- [ ] **No server-side key material:** `passports` schema (`backend/src/db/schema.ts`) has no key column; endpoints reject >32 KiB ciphertext (`413`) and non-12-byte IV (`400`).
- [ ] **Constant-time check & no enumeration:** Unknown code, invalid `revokeToken`, wrong `codeWord`, expired, and revoked passports all return the same `401` envelope and run constant-time verification.
- [ ] **Irreversible wipe on revoke/expiry:** Both `ciphertext` and `iv` become `NULL` in Postgres upon revoke or expiry cleanup.

## 3. Staff Auth, MFA, CSRF & RBAC

- [ ] **Password & TOTP storage:** Passwords hashed with explicit `Argon2id` (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`); TOTP secrets encrypted with AES-256-GCM + random 96-bit IVs using `APP_ENCRYPTION_KEY`.
- [ ] **Cookie & session lifecycle:** `sp_staff_session` cookie is `httpOnly` + `SameSite=Strict` (+ `Secure` in non-dev/test); DB stores SHA-256 token hash only; MFA verification rotates the token; 30-min idle timeout enforced.
- [ ] **CSRF protection:** Every `POST`/`PATCH`/`DELETE` under `/api/v1/auth/*` and `/api/v1/staff/*` checks `Origin` against `CORS_ORIGINS` and requires `x-safepath-csrf: 1`.
- [ ] **Least-privilege RBAC & SSE filtering:** All 6 roles + unauthenticated + pre-MFA states enforced across every staff endpoint; SSE stream filters alerts (`responder`/`admin`) vs service-scoped passport/referral events.

## 4. Privacy, Disguise & Synthetic Discipline

- [ ] **K-anonymity (`K_ANON_MIN = 5`):** `GET /api/v1/staff/gaps` suppresses counts `< 5` and rejects non-responder/non-admin roles (`403`).
- [ ] **Production seed guard:** `seedDatabase` and `scripts/seed.ts` throw when `NODE_ENV=production`.
- [ ] **AI safety:** `AI_ENABLED=false` performs zero outbound calls and `@anthropic-ai/sdk` is absent from dependencies.
- [ ] **Calc Plus disguise entry bundle clean:** `frontend/web/dist/index.html` and entry chunk contain no `Safe Path` / GBV terms, no `api.ts` endpoints, and no `@safe-path/shared` synthetic fixtures.

## 5. Known Limitations & Post-Hackathon Gaps

- **Stubbed / simulated components:** `/api/v1/ai/classify` returns a safe disabled stub (`AI_ENABLED=false`), `/ussd`, `/sms/inbound`, and `/alerts` are simulated endpoints, and `scripts/check-palette.ts` / `scripts/check-disguise-bundle.ts` are still scaffolding stubs.
- **Local Node version mismatch vs `.nvmrc`:** `.nvmrc` and `engines.node` specify `^20.0.0`; ensure CI and local verification include a Node 20 runtime test run even if host OS runs Node 24.
- **Real content & keys before pilot:** Synthetic seed data must never be treated as real directories; Ed25519 receipt signing uses an ephemeral dev keypair unless `RECEIPT_PRIVATE_KEY` is configured via env.
