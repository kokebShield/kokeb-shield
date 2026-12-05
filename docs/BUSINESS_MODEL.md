# Safe Path Sustainability & Business Model

## Non-Negotiable Principles

1. **Survivors never pay.** There are no ads in the app.
2. **Survivor data is never sold or shared** outside her explicit, expiring consent.
3. **No referral commissions** from service providers (zero conflict of interest).
4. **Listing in the survivor directory is always free.**
5. **Revenue comes from one yearly fee** paid by partner organizations for the **Partner Portal** (workflow automation, Tell-once Passport intake, live capacity tools, and anonymized reporting).

---

## Example Organization (Mid-Sized Ethiopian NGO)

- **Organization:** Mid-sized Ethiopian women's support NGO operating two regional offices with 18 total staff.
- **Volume & seats:** ~400 survivor support cases per year [Assumption], with 10 staff members (intake officers, counselors, and a coordinator) using the Partner Portal.
- **Exchange rate used:** **1 USD = 164 ETB** (based on Commercial Bank of Ethiopia transactional rate ~161.5–164.7 ETB).

### Yearly Fee

- **131,200 ETB / year (\$800 USD / year)** [Assumption].
- Saving just **20 minutes per case [Assumption]** via structured Tell-once Passport handoffs recovers **~133 staff hours/year [Estimate]**—far more value than the annual fee—and annual ETB invoicing fits donor grant cycles.

### Cost to Serve This Organization [Estimates]

| Cost Category             | What It Covers                                                              | Yearly Cost (ETB) | USD (@ 164 ETB) |
| :------------------------ | :-------------------------------------------------------------------------- | ----------------: | --------------: |
| **Hosting & security**    | Share of cloud server, encrypted PostgreSQL DB, backups, and MFA            |        32,800 ETB |           \$200 |
| **AI calls**              | On-device rules handle most chats free; scrubbed ambiguous queries call LLM |         6,560 ETB |            \$40 |
| **USSD / SMS**            | Low-connectivity referral alerts and verification texts (~400 cases)        |        13,120 ETB |            \$80 |
| **Support**               | Ongoing helpdesk, bug fixes, and portal updates                             |        16,400 ETB |           \$100 |
| **Onboarding & training** | Initial 2-hour staff workshop, setup, and Amharic/English guide             |        24,600 ETB |           \$150 |
| **Total cost to serve**   |                                                                             |    **93,480 ETB** |       **\$570** |

### Simple Result

- **Yearly fee received:** `131,200 ETB` (`$800`)
- **Estimated cost to serve:** `- 93,480 ETB` (`$570`)
- **Net yearly surplus:** **`+37,720 ETB` (`+$230`)** reinvested into platform security and updates.

---

## Scaling Effect

As more organizations like this join, **core platform engineering, base cloud hosting, and security maintenance stay mostly fixed** and are shared across all partners. **AI calls, USSD/SMS messages, onboarding workshops, and support hours grow** with each new organization, but at lower marginal cost because software and training materials already exist.

## Judge Pitch (60 Words)

> Survivors use Safe Path completely free, with zero ads, data sales, or referral commissions, and directory listing is always free. To sustain the platform, a partner NGO pays one flat yearly fee of 131,200 ETB (\$800) for the Partner Portal—covering hosting, security, AI routing, USSD/SMS, training, and support—while saving staff intake hours and leaving a small surplus for maintenance.
