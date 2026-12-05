# Translation & Voice Audio Workflow (`Safe Path`)

This guide explains how Safe Path prepares multilingual Picture Mode card translations (`am`, `om`, `ti`) and voice prompt audio clips while keeping safety-critical advice accurate and transparent.

## 1. Source of Truth & Hard Safety Rules

- **Source of truth:** English text in [packages/content/picture-cards.json](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/packages/content/picture-cards.json). Never alter its medical, legal, or emergency meaning during translation.
- **Exact emergency numbers preserved verbatim:**
  - National GBV Helpline: `7711` (toll-free)
  - EWLA Legal Aid: `+251 11 550 8394`
  - Police: `991`
- **Draft labeling:** Every non-English machine translation is marked `"reviewStatus": "draft"` and `"translationSource": "machine-translation"`, and displays `"Draft translation: not yet reviewed by a native speaker."` in the card footer. Every TTS clip is marked `"source": "tts"` and `"reviewStatus": "draft"` and displays `"draft voice"` in `AudioPlayer`.
- **Privacy:** Only static card text is passed to translation/TTS tools. No user inputs or session data ever leave the device.

## 2. How to Run Translation & Audio Generation

### Environment Variables (never commit secrets)

Configure these in `.env` (see [.env.example](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/.env.example)):

```bash
TTS_PROVIDER=manual   # "manual" | "mock" | "http"
TTS_API_KEY=          # required only when TTS_PROVIDER=http
TTS_BASE_URL=         # your configured TTS HTTP POST endpoint (never hardcoded)
TTS_SUPPORTED_LANGS=am,om,ti,en
```

### Generate Translation Review Sheet + Segment Audio

```bash
# 1. Mock mode (generates short audible beep MP3s for testing AudioPlayer + CSV sheets)
TTS_PROVIDER=mock pnpm audio:generate

# Or filter specific priority cards / language (Stage 1 Amharic batch):
TTS_PROVIDER=mock pnpm exec tsx scripts/generate-audio.ts --langs am --cards card-danger-now,card-need-doctor,card-legal-help,card-safe-place

# 2. Manual mode (writes docs/audio-script-sheet.csv and docs/audio-script-sheet.md for external/human TTS):
TTS_PROVIDER=manual pnpm audio:generate

# 3. Validate all audio clips (missing, <400B, >20s/500KB, silent):
npm run audio:check
```

Phone numbers (`7711`, `+251 11 550 8394`, `991`) are expanded digit-by-digit using [packages/content/pronunciation.json](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/packages/content/pronunciation.json) before TTS synthesis so helpline numbers remain crystal clear when spoken aloud.

## 3. Reviewer Approval Workflow

1. Open [docs/translation-review-sheet.csv](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/docs/translation-review-sheet.csv). Priority cards (`card-danger-now`, `card-need-doctor`, `card-legal-help`, `card-safe-place`, `card-hotlines`) appear first and are marked `[PRIORITY REVIEW]`.
2. A fluent native speaker checks each `translation` column against `english` for clarity, calm tone, simple words (<15 words per spoken segment), and exact hotline digits.
3. Fill in the reviewer's initials/role in `reviewer` and change `status` to `reviewed`.
4. Update the approved text in `packages/content/picture-cards.json` and set `reviewStatus[lang]` to `"reviewed"` and `translationSource[lang]` to `"human"`.

## 4. Replacing a TTS Clip with a Native Human Recording

1. Record calm spoken MP3 clips (each under 20 seconds, under 500 KB) using the matching filename from [docs/audio-script-sheet.md](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/docs/audio-script-sheet.md), e.g.:
   `backend/public/audio/am/card-need-doctor_step-1_am.mp3` (and copy to `frontend/web/public/audio/am/...` for offline mock/PWA bundling).
2. In [packages/content/audio-manifest.json](file:///C:/Users/Windows%2010%20x64/Desktop/cal/calc/packages/content/audio-manifest.json), update that entry's `source` from `"tts"` to `"human"`, set `reviewStatus` to `"reviewed"`, and update `durationSec`.
3. Re-run `npm run audio:check` to confirm valid size and non-silent audio.

## 5. Known Limits

- **Machine translation & TTS quality:** Automated translation and synthetic speech frequently make phrasing, tone, or pronunciation errors — **especially for Afaan Oromoo (`om`) and Tigrinya (`ti`)**, which have lower commercial TTS support than English or Amharic. All `draft` tags remain visible until native speakers verify both wording and audio.
- **No automatic moderation:** Never set `reviewStatus` to `"reviewed"` automatically in scripts.
