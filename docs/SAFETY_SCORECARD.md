# Safety Scorecard

Owner: Elsa. Review status: client-core slice implemented; integrated build pending.

| Check                                      | Status         | Evidence                                                                       |
| ------------------------------------------ | -------------- | ------------------------------------------------------------------------------ |
| Neutral entry and lazy protected area      | Pass           | `frontend/web/src/main.tsx`, `boot.ts`, disguise bundle check                  |
| Quick exit                                 | Pass           | `frontend/web/src/lib/quickExit.ts`                                            |
| Inactivity lock and failed-attempt lockout | Pass           | `autoLock.ts`, `lockout.ts`                                                    |
| Opt-in local-data deletion                 | Pass           | `wipe.ts`; vault API is not wired to a user flow yet                           |
| Minimal collection and honest limits       | Pass           | Protected shell copy, `KNOWN_LIMITATIONS.md`                                   |
| Keyboard/focus baseline                    | Partial        | Native controls and visible focus; Playwright/axe coverage remains to be added |
| Real service verification                  | Not applicable | Synthetic demo data only                                                       |
