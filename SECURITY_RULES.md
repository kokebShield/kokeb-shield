# Security and Do-No-Harm Rules

All contributors to Safe Path must follow these rules at all times:

1. **Synthetic data only:** Use synthetic placeholder data only, and clearly label all demo screens and records as `SYNTHETIC`.
2. **Zero real survivor info:** Never put real survivor information, real phone numbers, real names, or real case details in code, tests, fixtures, screenshots, commit messages, or AI prompts.
3. **Private repo & 2FA:** Keep the repository private during development and require 2FA for all contributor accounts.
4. **Secrets only in env:** Never commit secrets, tokens, or credentials. Only `.env.example` with non-secret local placeholders may be committed; `.env` and `.env.*` are gitignored.
5. **Run gitleaks before pushing:** Run `gitleaks` locally (via pre-push hook or `pnpm gitleaks`) before pushing branches.
6. **Verify packages before installing:** Verify every npm package exists on the npm registry before installing. Never install unverified or AI-guessed package names.
7. **No unapproved dependencies:** Do not add packages outside the team's approved dependency list without team review and approval.
8. **PR review required:** No direct pushes to `main`. Every change goes through a pull request reviewed by the assigned reviewer pair.
9. **Mark unreviewed content as draft:** Any user-facing copy, translation, or guidance not verified by a native speaker / domain reviewer must remain marked `draft`.
10. **No analytics, trackers, or third-party CDNs:** Never add analytics, telemetry, crash reporters, external fonts, third-party CDN scripts, or external map tiles.
11. **Logs record events, not people:** API logs must redact request bodies, headers, cookies, IPs, names, phone numbers, locations, and message text. Retention is capped at 7 days (`MAX_LOG_RETENTION_DAYS = 7`).
12. **Keys never leave the device:** Client-side encryption keys (when implemented via WebCrypto) must stay strictly on-device and never be transmitted to the server.
13. **Never overclaim:** Never claim the app is secure, anonymous, or untraceable, and never claim a feature we have not built. Always state honest limitations clearly.
