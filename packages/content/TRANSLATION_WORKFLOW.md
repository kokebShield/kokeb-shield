# Translation & Native-Speaker Review Workflow

Safe Path never uses silent machine translation (R10). Any language that has not been reviewed by a native speaker stays in `"draft"` status and automatically falls back to English with a **"Translation pending, showing English"** notice.

---

## Step-by-Step Guide (No Coding Required)

### 1. Export English Strings to a Spreadsheet (CSV)

An engineer runs the export command to generate a spreadsheet file for the target language (`am`, `om`, or `ti`):

```bash
pnpm content:export-csv am > am-review.csv
```

The CSV has six columns:

- `key` — internal label ID (do not edit)
- `en` — approved English source text (do not edit)
- `translation` — **leave blank or fill in the reviewed translation**
- `status` — `"draft"` or `"reviewed"`
- `reviewed_by` — reviewer's name or initials (required for `"reviewed"`)
- `reviewed_at` — review date, e.g. `2026-12-04` (required for `"reviewed"`)

### 2. Native-Speaker Review & Language Checks

Open the CSV in LibreOffice Calc, Google Sheets, or Excel using **UTF-8** encoding so Ge'ez script and Qubee characters are preserved.

When reviewing translations, confirm these three language-specific details:

1. **Ge'ez homophones (Amharic & Tigrinya):** Several fidel characters share the same sound (e.g. `ሀ`/`ሐ`/`ኀ`, `ሰ`/`ሠ`, `አ`/`ዐ`, `ጸ`/`ፀ`). Confirm the standard, natural spelling used in everyday Ethiopian health and support communication so on-device search and NLP matching stay consistent.
2. **Qubee apostrophes (Afaan Oromoo):** Confirm that glottal stops (`'`) are placed accurately and use a plain straight apostrophe (`'`), not curly/smart quotes added by a spreadsheet program.
3. **Tigrinya vs. Amharic differences:** Never copy Amharic words, idioms, or grammar into Tigrinya (or vice versa). Each language must be translated and checked independently by a native speaker of that language.

Also confirm:

- Tone is calm, respectful, and non-judgmental.
- Safety-critical terms (medical windows, legal options, emergency actions) match the domain-expert review.

### 3. Mark Reviewed & Import Back to JSON

Once all strings are checked, the reviewer sets `status` to `reviewed`, fills `reviewed_by` and `reviewed_at`, and sends the CSV back. An engineer imports it into `packages/content/locales/<lang>/ui.json`:

```bash
pnpm content:import-csv am am-review.csv
```

If `status` is `"reviewed"` and both `reviewed_by` and `reviewed_at` are filled, `TODO_REVIEW` is automatically set to `false` and the UI will stop showing the "Translation pending" notice for that language.
