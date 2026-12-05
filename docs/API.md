# Safe Path API Contracts (`/api/v1`)

All endpoints use JSON (except `GET /staff/stream`, which uses Server-Sent Events) and validate both inputs and outputs with Zod schemas exported from `@safe-path/shared`.

## Security, Privacy & Error Envelope

- **Error shape:** All non-2xx responses return `{ "error": { "code": "<ErrorCode>", "message": "<safe summary>" } }` with no stack traces or internal details.
- **No plaintext survivor data on server:** Passports store only client-encrypted `ciphertext`, `iv`, `scopes`, `routing`, `status`, hashes of `codeWord` and `revokeToken`, and timestamps. **The decryption key never reaches the server**; the client conveys it to the receiving institution out of band (for example inside a QR code or URL `#` fragment, which browsers do not transmit in HTTP requests).
- **Max ciphertext size:** `32,768` bytes decoded (`44,000` base64 chars); `iv` must decode to `12` bytes (96-bit AES-GCM IV).
- **Staff auth & CSRF:** Staff routes require an `httpOnly`, `SameSite=Strict` (`Secure` outside local dev) session cookie, MFA verification (`TOTP`), an allowlisted `Origin`, and the custom header `x-safepath-csrf: 1` on state-changing requests (`POST`, `PATCH`, `DELETE`).
- **Log redaction:** Logs record events only, never request bodies, headers, cookies, IPs, names, phones, locations, message text, ciphertext, or codes.

---

## Route Inventory & Status

| Method & Path                              | Auth / Role                                | Rate Limit                   | Current Status              | Notes                                |
| ------------------------------------------ | ------------------------------------------ | ---------------------------- | --------------------------- | ------------------------------------ |
| `GET /api/v1/health`                       | Public                                     | Global (100/min)             | **Implemented**             | Returns `{ "status": "ok" }`         |
| `GET /api/v1/services`                     | Public                                     | Global (100/min)             | **Implemented (Synthetic)** | Synthetic directory list + ETag      |
| `GET /api/v1/services/:id`                 | Public                                     | Global (100/min)             | **Implemented (Synthetic)** | Synthetic directory item + ETag      |
| `POST /api/v1/passports`                   | Public                                     | Tight (10/min/IP)            | **Implemented**             | Create encrypted passport            |
| `POST /api/v1/passports/status`            | Public                                     | Tight (10/min/IP + per code) | **Implemented**             | Check status via token/codeWord      |
| `DELETE /api/v1/passports/:id`             | Public (revokeToken)                       | Tight (10/min/IP)            | **Implemented**             | Revoke & wipe ciphertext             |
| `POST /api/v1/ai/classify`                 | Public                                     | Moderate (20/min/IP)         | **Stubbed (Route Shell)**   | `AI_ENABLED=false` safe disabled msg |
| `POST /api/v1/receipts/sign`               | Public                                     | Tight (15/min/IP)            | **Implemented**             | Ed25519 sign SHA-256 hex digest      |
| `GET /api/v1/receipts/public-key`          | Public                                     | Global (100/min)             | **Implemented**             | Ed25519 verification key             |
| `POST /api/v1/ussd`                        | Public                                     | Moderate (30/min/IP)         | **Simulated**               | Mock USSD menu only                  |
| `POST /api/v1/sms/inbound`                 | Public                                     | Moderate (30/min/IP)         | **Simulated**               | Mock SMS keyword reply               |
| `POST /api/v1/alerts`                      | Public                                     | Tight (10/min/IP)            | **Simulated**               | Coarse region; no auto-dispatch      |
| `POST /api/v1/auth/login`                  | Public (Staff creds)                       | Tight (10/min/IP)            | **Implemented (Synthetic)** | Argon2id + lockout                   |
| `POST /api/v1/auth/mfa`                    | Staff pre-MFA session                      | Tight (10/min/IP)            | **Implemented (Synthetic)** | TOTP verify + session rotation       |
| `POST /api/v1/auth/logout`                 | Staff authenticated                        | Global (100/min)             | **Implemented**             | Invalidates session                  |
| `GET /api/v1/auth/me`                      | Staff authenticated                        | Global (100/min)             | **Implemented**             | Current staff profile                |
| `POST /api/v1/staff/passports/redeem`      | Staff (all clinical/support roles + admin) | Tight (20/min/staff & code)  | **Implemented**             | Redeem by 6-char code                |
| `GET /api/v1/staff/intake`                 | Staff (service-scoped + admin)             | Global (100/min)             | **Implemented**             | Metadata queue only                  |
| `PATCH /api/v1/staff/passports/:id/status` | Staff (service-scoped + admin)             | Global (100/min)             | **Implemented**             | Enforces state machine               |
| `POST /api/v1/staff/referrals`             | Staff (service-scoped + admin)             | Global (100/min)             | **Implemented**             | Warm handoff                         |
| `PATCH /api/v1/staff/service/capacity`     | Owning service staff / admin               | Global (100/min)             | **Implemented**             | Update capacity status               |
| `GET /api/v1/staff/gaps`                   | Staff (`responder`, `admin`)               | Global (100/min)             | **Implemented**             | k-anonymized (`K_ANON_MIN = 5`)      |
| `GET /api/v1/staff/audit`                  | Staff (`admin` only)                       | Global (100/min)             | **Implemented**             | Paginated event metadata             |
| `GET /api/v1/staff/stream`                 | Staff authenticated                        | Global (100/min)             | **Implemented**             | SSE filtered by role                 |

---

## Public Endpoints

### `GET /api/v1/health`

- **Status codes:** `200`
- **Response (`200`):**

```json
{ "status": "ok" }
```

### `GET /api/v1/services`

- **Query:** `type?`, `region?`, `language?`, `capacity_status?`, `page=1`, `limit=20`
- **Status codes:** `200`, `304`, `400`
- **Response (`200`):**

```json
{
  "items": [
    {
      "id": "svc-synthetic-001",
      "type": "health_facility",
      "names": {
        "en": "Synthetic Demo Health Centre A (SYNTHETIC)",
        "am": "TODO_REVIEW",
        "om": "TODO_REVIEW",
        "ti": "TODO_REVIEW"
      },
      "region": "Synthetic Region A",
      "zone": "Synthetic Zone 1",
      "woreda": "Synthetic Woreda 01",
      "landmark": "SYNTHETIC landmark placeholder A",
      "phone_public": "SYNTHETIC-0000",
      "hours": "24/7 (SYNTHETIC)",
      "languages": ["en", "am"],
      "female_staff": true,
      "accessibility": ["step_free_entry"],
      "capacity_status": "available",
      "source": "SYNTHETIC_SEED",
      "verified_by": null,
      "verified_at": null,
      "synthetic": true,
      "content_ids": ["care-placeholder-01"]
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20,
  "synthetic": true
}
```

### `GET /api/v1/services/:id`

- **Status codes:** `200`, `304`, `404`
- **Response (`200`):** `{ "service": { ... } }`

### `POST /api/v1/passports`

- **Request:**

```json
{
  "ciphertext": "<base64, max 32768 bytes decoded>",
  "iv": "<base64, 12 bytes>",
  "scopes": ["triage_summary"],
  "routing": "svc-synthetic-001",
  "codeWord": "optional-secret-phrase",
  "consent": true
}
```

- **Status codes:** `201`, `400`, `413`, `429`
- **Response (`201`, returned once):**

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "code": "2A3B4C",
  "expiresAt": "2026-12-05T12:00:00.000Z",
  "revokeToken": "<random token returned once>"
}
```

### `POST /api/v1/passports/status`

- **Request:** `{ "code": "2A3B4C", "revokeToken": "..." }` (or `"codeWord": "..."`)
- **Status codes:** `200`, `400`, `401` (uniform error on unknown/invalid credentials), `429`
- **Response (`200`):** `{ "status": "issued", "expiresAt": "...", "updatedAt": "..." }`

### `DELETE /api/v1/passports/:id`

- **Request:** `{ "revokeToken": "..." }`
- **Status codes:** `200`, `400`, `401`, `429`
- **Response (`200`):** `{ "id": "...", "status": "revoked", "revokedAt": "..." }`

### `POST /api/v1/ai/classify`

- **Request:** `{ "text": "...", "language": "en", "smartAssistOptIn": false }`
- **Status codes:** `200`, `400`, `429`
- **Response (`200` when `AI_ENABLED=false`):** `{ "mode": "disabled", "message": "Server AI classification is disabled; use on-device rules engine.", "category": "uncertain", "danger": false, "confidence": 0, "contentIds": [], "script": "latin", "language": "en" }`

### `POST /api/v1/receipts/sign` & `GET /api/v1/receipts/public-key`

- **Sign Request:** `{ "hash": "<64-char SHA-256 hex>", "clientTimestamp": "2026-12-04T12:00:00.000Z" }`
- **Sign Response (`200`):** `{ "hash": "...", "signedAt": "...", "keyId": "...", "signature": "<base64 Ed25519 signature over hash|signedAt>" }`
- **Public Key Response (`200`):** `{ "keyId": "...", "algorithm": "Ed25519", "publicKeyPem": "-----BEGIN PUBLIC KEY-----..." }`

### `POST /api/v1/ussd` (SIMULATED)

- **Request:** `{ "sessionId": "sim-1", "serviceCode": "*000#", "text": "" }`
- **Response (`200`):** `{ "simulated": true, "directive": "CON", "message": "SIMULATED USSD MENU...", "contentIds": ["..."] }`

### `POST /api/v1/sms/inbound` (SIMULATED)

- **Request:** `{ "keyword": "HELP", "locale": "en" }`
- **Response (`200`):** `{ "simulated": true, "reply": "SIMULATED SMS REPLY...", "contentIds": ["..."] }`

### `POST /api/v1/alerts` (SIMULATED)

- **Request:** `{ "kind": "checkin", "regionCoarse": "Synthetic Region A" }`
- **Response (`201`):** `{ "id": "...", "kind": "checkin", "regionCoarse": "Synthetic Region A", "status": "open", "simulated": true, "notice": "SIMULATED ALERT: Visible to opted-in demo responders only. No automatic dispatch.", "createdAt": "..." }`

---

## Staff Endpoints

- **`POST /api/v1/auth/login`**: `{ "email": "...", "password": "..." }` -> `200 { "mfaRequired": true, "staff": { ... } }` (`401`, `423` when locked out, `429`). Sets pre-MFA `httpOnly` cookie.
- **`POST /api/v1/auth/mfa`**: `{ "code": "123456" }` -> `200 { "authenticated": true, "staff": { ... } }` (`401`, `429`). Rotates session token.
- **`POST /api/v1/auth/logout`**: -> `200 { "ok": true }`.
- **`GET /api/v1/auth/me`**: -> `200 { "staff": { "id", "serviceId", "role", "email", "mfaVerified" } }`.
- **`POST /api/v1/staff/passports/redeem`**: `{ "code": "2A3B4C" }` -> `200 { "id", "status": "redeemed", "ciphertext", "iv", "scopes", "routing", "createdAt", "expiresAt" }` (`403`, `404`, `410` expired/revoked).
- **`GET /api/v1/staff/intake`**: Query `status?`, `page=1`, `limit=20` -> `200 { "items": [{ "id", "status", "scopes", "routing", "createdAt", "expiresAt" }], "total", "page", "limit" }` (metadata only).
- **`PATCH /api/v1/staff/passports/:id/status`**: `{ "status": "accepted" }` -> `200 { "id", "status", "updatedAt" }` (`409` on invalid transition).
- **`POST /api/v1/staff/referrals`**: `{ "passportId": "...", "toServiceId": "..." }` -> `201 { "id", "passportId", "fromServiceId", "toServiceId", "status": "pending", "createdAt" }`.
- **`PATCH /api/v1/staff/service/capacity`**: `{ "capacity_status": "limited" }` -> `200 { "id", "capacity_status", "updatedAt" }`.
- **`GET /api/v1/staff/gaps`**: Query `region?` -> `200 { "kMin": 5, "cells": [{ "region", "serviceType", "count": null, "suppressed": true }], "generatedAt" }`.
- **`GET /api/v1/staff/audit`**: Query `page=1`, `limit=25` (`admin` only) -> `200 { "items": [{ "id", "actorStaffId", "action", "objectType", "objectId", "at" }], "total", "page", "limit" }`.
- **`GET /api/v1/staff/stream`**: `text/event-stream` emitting `heartbeat`, `referral.created`, `alert.created`, `passport.updated` events filtered by staff role.
