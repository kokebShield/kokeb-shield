# Safety-Critical Content Review Checklist

Every item marked `safety_critical: true` must be verified by the appropriate domain expert before its `status` can change from `"draft"` to `"reviewed"` and `TODO_REVIEW` can be set to `false`.

| Item ID                        | File                  | What Must Be Verified                                                                                     | Who Should Verify                                     | Status         |
| ------------------------------ | --------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------- |
| `helpline-placeholder-01`      | `helplines.json`      | Verified national helpline number, operating hours, toll-free status, and supported languages             | Counsellor / Responder + Native Speaker               | Pending Review |
| `helpline-placeholder-02`      | `helplines.json`      | Verified support line number, operating hours, and scope of counselling/referrals                         | Counsellor / Responder + Native Speaker               | Pending Review |
| `scenario-immediate-danger-01` | `scenarios.json`      | Immediate danger routing, safe-contact phrasing, and local emergency guidance                             | Responder / Counsellor + Native Speaker               | Pending Review |
| `plan-step-safe-space-01`      | `plan-steps.json`     | Local safe-space guidance and emergency exit steps                                                        | Responder / Counsellor + Native Speaker               | Pending Review |
| `care-sv-window-01`            | `care-sv.json`        | Exact medical care windows (e.g., PEP, emergency contraception, evidence collection) and clinical wording | Nurse + Native Speaker                                | Pending Review |
| `rights-reporting-01`          | `rights-cards.json`   | Ethiopian legal rights, police/specialised unit reporting procedures, and confidentiality rules           | Legal Officer + Native Speaker                        | Pending Review |
| `friction-privacy-02`          | `friction-cards.json` | Confidentiality practices and privacy protections at local clinics and one-stop centres                   | Nurse / Counsellor + Native Speaker                   | Pending Review |
| `tech-abuse-monitoring-01`     | `tech-abuse.json`     | Safe device/stalkerware guidance that does not increase monitoring risk                                   | Counsellor / Digital-Safety Reviewer + Native Speaker | Pending Review |
