# Safe Path Content Taxonomy

All user-facing content is organized into four drawers. Every content item is validated against `@safe-path/shared` schemas and carries `status` (`"draft"` or `"reviewed"`), `TODO_REVIEW`, `safety_critical`, `source`, and `locales`.

Draft items (`status: "draft"`) must set `TODO_REVIEW: true` and must be badged **"Draft, not reviewed"** in the demo UI. Reviewed items (`status: "reviewed"`) require `reviewed_by` and `reviewed_at` and set `TODO_REVIEW: false`.

---

## The Four Drawers

### 1. Immediate Safety (`immediate_safety`)

- **Purpose:** Urgent danger response, crisis contact, and immediate exit/safety planning. Danger detection always surfaces helplines first (R7).
- **Content types:**
  - `Helpline` (`helplines.json`) — crisis hotlines and emergency contacts
  - `PlanStep` (`plan-steps.json`) — actionable immediate safety steps
  - `Scenario` (`scenarios.json`) — urgent situation recognition and routing

### 2. Support Options (`support_options`)

- **Purpose:** Accessing health, psychosocial, shelter, and community support, plus navigating common barriers when seeking help.
- **Content types:**
  - `CareItem` (`care-sv.json`) — medical/psychosocial care options and time-sensitive care windows
  - `Helpline` (`helplines.json`) — non-emergency counselling and support lines
  - `Scenario` (`scenarios.json`) — support-seeking situations
  - `FrictionCard` (`friction-cards.json`) — practical guidance for overcoming service access friction

### 3. Rights (`rights`)

- **Purpose:** Plain-language information on legal protections and reporting options. Never provides legal verdicts (R7) and never includes unreviewed legal claims (R10).
- **Content types:**
  - `RightsCard` (`rights-cards.json`) — reviewed rights and reporting-process cards
  - `Scenario` (`scenarios.json`) — rights-related situations

### 4. Digital Safety (`digital_safety`)

- **Purpose:** Recognising and reducing tech-facilitated abuse, device/account monitoring, and maintaining Calc Plus disguise hygiene.
- **Content types:**
  - `TechAbuseItem` (`tech-abuse.json`) — device, account, and stalkerware/monitoring safety items
  - `PlanStep` (`plan-steps.json`) — digital safety action steps

---

## Categories (`Category`)

`physical` | `sexual` | `psychological` | `economic` | `harmful_practice` | `tech_facilitated` | `trafficking` | `child_safety` | `unknown`

## Languages & Scripts

- **Languages (`Language`):** `en` (English), `am` (Amharic), `om` (Afaan Oromoo), `ti` (Tigrinya)
- **Scripts (`Script`):** `geez` | `latin` | `mixed`
