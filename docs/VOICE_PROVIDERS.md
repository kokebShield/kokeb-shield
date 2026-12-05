# Safe Path Voice Architecture & Provider Evaluation

## 1. Current Implementation (Web)

Safe Path integrates multilingual voice input (ASR) and voice output (TTS) behind clean provider interfaces so browser and hosted Ethiopian-language engines can be swapped without changing UI components:

- **ASR (`AsrProvider`)**: [`frontend/web/src/lib/voice/asr.ts`](../frontend/web/src/lib/voice/asr.ts)
  - Active implementation: `WebSpeechAsrProvider` wrapping browser `SpeechRecognition` / `webkitSpeechRecognition`.
  - Language mapping: `en` -> `en-US`, `am` -> `am-ET`, `om` -> `om-ET`, `ti` -> `ti-ET`.
- **TTS (`TtsProvider`)**: [`frontend/web/src/lib/voice/tts.ts`](../frontend/web/src/lib/voice/tts.ts)
  - Active implementation: `WebSpeechTtsProvider` wrapping `window.speechSynthesis`.
  - Supports `speak`, `pause`, `resume`, and `stop`.

## 2. Voice Safety & Privacy Rules

- **Intentional activation only**: Recording only begins when the user taps **Speak**, and stops when the user taps **Stop recording** or cancels. No background or passive listening is ever performed.
- **Editable transcript before sending**: Captured speech is shown in an editable preview box so the user can review, edit, or cancel before any text is processed or sent.
- **No silent audio storage**: Safe Path does not store raw audio recordings locally or on the server.
- **Never auto-plays TTS**: Assistant messages only play aloud when the user explicitly taps **Listen**.
- **Graceful fallback**: If the microphone is denied or the browser does not support Web Speech APIs, Safe Path shows a calm status notice and keeps full text/card interaction available.

## 3. Evaluation of Ethiopian Language Providers

### Dataset.ET Hohe Amharic ASR (`snapwre/hohe-asr-amharic`)

- **What it is**: Open CC-BY-4.0 Amharic speech recognition dataset/model ecosystem (16 kHz mono audio) hosted on Hugging Face (`snapwre/hohe-asr-amharic`).
- **Integration reality**: It is **not** a zero-setup browser API. Using it in production requires running a dedicated ASR inference endpoint (e.g., Python/FastAPI or Hugging Face Inference Endpoint) that accepts 16 kHz mono audio from a backend proxy.
- **Status**: Evaluated and ready to plug into `AsrProvider` via a backend `/api/v1/voice/asr` proxy once an inference host is provisioned. Not active in the current client-only bundle.

### Phonetico TTS (`https://api.phonetico.ai/v1/tts`)

- **What it is**: Commercial/hosted TTS API supporting Ethiopian languages (`amh` for Amharic, `tir` for Tigrinya, `orm` for Afaan Oromoo).
- **Integration reality**: Requires `Authorization: Bearer <PHONETICO_API_KEY>`, which must be kept on the backend (`/api/v1/voice/tts` proxy) and never exposed in frontend code. Sending assistant text to a third-party TTS API also requires explicit user consent.
- **Status**: Evaluated and ready to plug into `TtsProvider` via a backend proxy once `PHONETICO_API_KEY` is configured. Not active in the current build.

## 4. Known Limitations

- Browser `SpeechRecognition` and `speechSynthesis` support for `am-ET`, `om-ET`, and `ti-ET` depends on the user's device, OS voices, and browser vendor (Chromium-based browsers generally have the broadest Web Speech support).
- Localized UI strings for `am`, `om`, and `ti` remain marked `"status": "draft"` with `TODO_REVIEW: true` until reviewed by native speakers; when a non-English language is selected in Help Chat, Safe Path displays `"Translation pending, showing English"`.
