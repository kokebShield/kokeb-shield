# Threat Model

Owner: Elsa. Status: prototype review.

## Assets

- The user's safety choices, notes and optional vault records.
- The fact that the user opened the protected area.
- The integrity of reviewed support content and synthetic directory entries.

## Threats and mitigations

| Threat                              | Mitigation                                                                            | Remaining limitation                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Someone nearby checks the phone     | Neutral calculator entry, lazy protected chunk, in-memory session, fixed quick exit   | A person who watches the PIN can still enter                        |
| A shared browser exposes navigation | Protected area uses a hash boot and must use memory-only navigation                   | Browser history, cache and OS records are not erased                |
| Inactivity leaves the app open      | Five-minute inactivity auto-lock                                                      | Timer cannot protect a compromised device                           |
| Repeated PIN guesses                | Five failures trigger a one-minute lockout                                            | Demo PIN and client-side controls are not production authentication |
| Accidental collection               | No account, GPS, analytics or phone/name fields in the client core                    | Future features must pass the same review                           |
| Local data is exposed               | Vault is opt-in and uses WebCrypto AES-GCM-256 with PBKDF2-SHA256, 600,000 iterations | Stalkerware, backups and device compromise remain out of scope      |

## Security decisions

The entry bundle is checked for sensitive words before release. All demo content is synthetic. Quick exit returns to the neutral calculator but does not guarantee trace removal.
