# Architecture

## Monorepo Layers

1. **Client Disguise & Protected App (`frontend/web`)**: Opens as a neutral calculator entry shell (`Calc Plus`). The protected app lives under `src/app` and will be lazy-loaded into a separate chunk with an in-memory router (`MemoryRouter`) after unlock. `src/lib/api.ts` provides a typed API client with automatic fallback to `packages/shared` synthetic fixtures.
2. **Institution Portal (`frontend/portal`)**: Desktop-first React application for synthetic institutional workflows.
3. **API (`backend`)**: Fastify v5 server under `/api/v1` with Zod validation, Helmet CSP, CORS allowlist, rate limiting, central safe error handling, Pino log redaction, and PostgreSQL 16 + Drizzle ORM persistence.
4. **Shared Contracts (`packages/shared`)**: Zod schemas, enums, constants, and synthetic route fixtures shared across `web`, `portal`, and `api`.
5. **Domain Packages (`packages/nlp`, `packages/content`, `packages/ui`)**: Language processing, curated content/locales, and design tokens/UI primitives.

## Component Status

| Capability                                                                | Status                    | Notes                                                                                                    |
| ------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`                                                      | **Real**                  | Returns `{"status":"ok"}`                                                                                |
| PostgreSQL schema & Drizzle migrations                                    | **Real**                  | 8 tables with indexes, FKs, and CHECK constraints in `backend/src/db/`                                   |
| Synthetic directory (`GET /services`, `GET /services/:id`)                | **Synthetic / Real DB**   | Queries seeded synthetic services (`verified_by: null`, `TODO_REVIEW` locales) with ETag/Cache-Control   |
| Encrypted passports (`POST/STATUS/DELETE`, expiry worker)                 | **Real (Demo Keys)**      | Server stores only ciphertext/IV/hashes; decryption key stays out of band                                |
| Staff auth, TOTP MFA, session rotation, lockouts, RBAC                    | **Synthetic / Real DB**   | Argon2id, AES-256-GCM encrypted TOTP secrets, `httpOnly` + `SameSite=Strict` + CSRF guard                |
| Staff intake, referrals, capacity, k-anon gaps, audit, SSE                | **Real (Synthetic Data)** | K-anonymity suppresses gap counts `< 5`; SSE filters alerts to `responder`/`admin`                       |
| Evidence timestamping (`POST /receipts/sign`, `GET /receipts/public-key`) | **Real (Dev Keys)**       | Ed25519 signs `${hash}                                                                                   | ${signedAt}` only; stores nothing |
| Client API + mock fallback (`frontend/web/src/lib/api.ts`)                | **Real + Mock Fallback**  | Typed Zod client falling back to `@safe-path/shared` fixtures on offline/5xx/mock mode                   |
| USSD, SMS inbound, and alerts (`POST /ussd`, `/sms/inbound`, `/alerts`)   | **Simulated**             | Mock gateway / coarse region only; no telecom integration or dispatch                                    |
| AI classification (`POST /ai/classify`)                                   | **Stubbed (Route Shell)** | `AI_ENABLED=false` safe disabled response; `lib/llm/{anthropic,prompts,outputFilter}` stubbed for Sosena |
| Calc Plus disguise, quick exit, auto-lock, WebCrypto vault                | Planned                   | Stubbed in `frontend/web/src/disguise` and `frontend/web/src/lib` (Elsa / Sosi)                          |
| Curated support content, locales, and on-device NLP                       | Planned                   | Placeholder files in `packages/content` and `packages/nlp` (Sosena)                                      |
| Institution Portal screens                                                | Planned                   | Placeholder shell in `frontend/portal` (Sosi / Jemmy)                                                    |
