# Local Setup & Deployment Guide

## Clean-Clone Steps

1. Ensure **Node.js 20 LTS** (matching `.nvmrc`) and **Docker** are installed.
2. Enable Corepack so `pnpm` uses the pinned version (`pnpm@10.34.9`):
   ```bash
   corepack enable
   ```
3. Install dependencies:
   ```bash
   pnpm install --frozen-lockfile
   ```
4. Copy the example environment file:
   - macOS / Linux: `cp .env.example .env`
   - Windows PowerShell: `Copy-Item .env.example .env`
5. Generate an Ed25519 dev keypair if testing `/api/v1/receipts/*` locally:
   ```bash
   pnpm exec tsx scripts/gen-receipt-keys.ts
   ```
6. Start PostgreSQL 16 locally:
   ```bash
   docker compose up -d postgres
   ```
   If host port `5432` is already in use on your machine, set `POSTGRES_PORT=5434` in `.env` (and update the port in `DATABASE_URL` / `TEST_DATABASE_URL` to `5434`) before running `docker compose up -d postgres`.
7. Create the separate test database when running integration tests locally:
   ```bash
   docker exec safepath-postgres createdb -U safepath_dev safepath_test
   ```
8. Run migrations and seed synthetic demo data (prints one-time dev staff credentials to stdout):
   ```bash
   pnpm seed
   ```
9. Start all apps (`web`, `portal`, `api`) in development mode:
   ```bash
   pnpm dev
   ```
10. Verify endpoints:

- API health: `GET http://127.0.0.1:3001/api/v1/health` -> `{"status":"ok"}`
- Web shell: `http://localhost:5173` (page title: `Calc Plus`)
- Portal placeholder: `http://localhost:5174`

## Environment Variables

| Variable              | Default / Example                                                               | Required                    | Description                                                                                     |
| --------------------- | ------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------- |
| `NODE_ENV`            | `development`                                                                   | Yes (default `development`) | Runtime environment (`development`, `test`, `production`)                                       |
| `PORT`                | `3001`                                                                          | Yes (default `3001`)        | Port the Fastify API listens on                                                                 |
| `LOG_LEVEL`           | `info`                                                                          | Yes (default `info`)        | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`)                   |
| `CORS_ORIGINS`        | `http://localhost:5173,http://localhost:5174`                                   | Yes                         | Comma-separated allowlist of allowed browser `Origin`s                                          |
| `APP_ENCRYPTION_KEY`  | `AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`                                  | Yes                         | 32-byte base64 AES-256-GCM key used to encrypt TOTP secrets at rest (replace outside local dev) |
| `RECEIPT_PRIVATE_KEY` | _(blank)_                                                                       | Optional                    | Base64 PKCS8 DER Ed25519 private key for `/api/v1/receipts/sign` (returns `503` if blank)       |
| `POSTGRES_PORT`       | `5432`                                                                          | Local Docker                | Host port bound on `127.0.0.1` for local Docker PostgreSQL                                      |
| `POSTGRES_USER`       | `safepath_dev`                                                                  | Local Docker                | PostgreSQL username for `docker-compose.yml`                                                    |
| `POSTGRES_PASSWORD`   | `safepath_dev_local_only`                                                       | Local Docker                | PostgreSQL password placeholder for `docker-compose.yml`                                        |
| `POSTGRES_DB`         | `safepath_dev`                                                                  | Local Docker                | PostgreSQL database name for `docker-compose.yml`                                               |
| `DATABASE_URL`        | `postgresql://safepath_dev:safepath_dev_local_only@127.0.0.1:5432/safepath_dev` | Yes                         | PostgreSQL connection string used by API, migrations, and `drizzle.config.ts`                   |
| `TEST_DATABASE_URL`   | _(optional)_                                                                    | Test runs                   | Separate PostgreSQL test database URL used by integration tests and `pnpm test:api-golden`      |
| `AI_ENABLED`          | `false`                                                                         | Yes (default `false`)       | Feature flag for optional LLM classification (`false` by default)                               |
| `AI_MODEL`            | _(blank)_                                                                       | No                          | Model identifier when `AI_ENABLED=true`                                                         |
| `ANTHROPIC_API_KEY`   | _(blank)_                                                                       | No                          | API key for optional Anthropic gateway when `AI_ENABLED=true`                                   |

## Deployment Notes

### Static Hosting (`frontend/web` & `frontend/portal`)

- Build both static bundles from root using `pnpm --filter @safe-path/shared build && pnpm --filter @safe-path/web build && pnpm --filter @safe-path/portal build`.
- Output directories: `frontend/web/dist` and `frontend/portal/dist`.
- Serve over HTTPS with strict CSP, no third-party CDNs/analytics, and `Cache-Control` configured for hashed `assets/` files.

### Container Hosting (`backend/`)

- Build and run the multi-stage non-root container via [backend/Dockerfile](file:///c:/Users/pc/calc/backend/Dockerfile) or `docker compose up -d` (which starts both PostgreSQL 16 and the API with healthchecks).
- Provide `DATABASE_URL`, `CORS_ORIGINS`, `APP_ENCRYPTION_KEY`, and optionally `RECEIPT_PRIVATE_KEY` as runtime secrets in the container host environment — never bake secrets into images.
- **Data residency & AI governance note:** Production deployment requires hosting infrastructure inside Ethiopia and scrubbing personal/identifying data before any external AI API call (see Proclamation 1321/2024; requirements to be confirmed with the legal lead prior to any real deployment).
