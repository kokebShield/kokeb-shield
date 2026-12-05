# Voice Prompt Audio Recordings (`backend/public/audio/`)

Replace these development placeholders with recordings by native speakers.
Use the exact naming pattern `<cardId>_<lang>.mp3` inside the matching language folder (`am/`, `om/`, `ti/`, `en/`).

## Files Listed in `packages/content/audio-manifest.json`

- `en/card-welcome-privacy_en.mp3`
- `am/card-welcome-privacy_am.mp3`
- `en/card-danger-now_en.mp3`
- `am/card-danger-now_am.mp3`
- `en/card-need-doctor_en.mp3`
- `am/card-need-doctor_am.mp3`
- `om/card-need-doctor_om.mp3`
- `ti/card-need-doctor_ti.mp3`
- `en/card-legal-help_en.mp3`
- `en/card-safe-place_en.mp3`
- `en/card-money-transport_en.mp3`
- `en/card-talk-someone_en.mp3`
- `en/card-hotlines_en.mp3`
- `en/card-not-your-fault_en.mp3`
- `en/card-exit-warning_en.mp3`
- `en/card-phone-safety_en.mp3`
- `en/card-your-rights_en.mp3`

## Generating Development Placeholders

Run from repo root:

```bash
pnpm audio:placeholders
```
