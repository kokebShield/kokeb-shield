# USSD simulator

Safe Path's `/ussd-demo` is a browser-only demonstration of how reviewed safety information could be reached from a basic phone. It uses the placeholder code `*000#` and is clearly labelled as a simulation. It does not connect to a telecom network, send SMS, place calls, or use a real shortcode.

The demo keeps the current session in memory only. It does not store phone numbers, request bodies, IP addresses, cookies, or dialling history. The server expires an in-memory session after two minutes of inactivity and applies a global rate limit. The browser falls back to the same menu tree when the API is unavailable.

All menu screens are limited to 160 characters. The hotline numbers shown are exactly 7711, EWLA +251 11 550 8394, and Police 991. Translations are draft content until reviewed by qualified GBV and language experts; the simulator warns that some feature phones cannot display Ge'ez script and provides an English/Latin fallback.

## What a real deployment would need

- A telecom partner such as Ethio telecom or Safaricom Ethiopia.
- An approved shortcode, service registration, gateway integration, monitoring, and an agreed safeguarding escalation process.
- Review and approval by GBV experts and fluent language reviewers before publishing any translated content.
- A privacy and retention assessment covering carrier records, phone call history, staff access, and emergency limitations.

Real USSD is not automatically anonymous: a carrier may retain traffic records and a phone can show dialling history. This demo makes no promises about real-world confidentiality and does not provide automatic emergency response.
