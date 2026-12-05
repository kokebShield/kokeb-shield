export interface RedactResult {
  redactedText: string;
  redactedCount: number;
}

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// Matches Ethiopian (+251..., 09..., 07...) and general 7+ digit phone numbers.
const PHONE_RE = /(?:\+251[\s-]?\d[\d\s-]{7,10}\d|\b0[79]\d[\d\s-]{6,9}\d\b|\+?\d[\d\s-]{6,12}\d)/g;
// Matches ID-like alphanumeric/numeric tokens (6+ digits or PREFIX-12345).
const ID_RE = /\b(?:[A-Z]{1,4}-\d{4,}|\d{6,})\b/g;
// Matches self-reported names ("my name is X Y", "I am X", "called X").
const NAME_INTRO_RE = /\b(my name is|i am|i'm|called)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/gi;
// Matches common location phrases ("in <Place>", "at <Place>", "near <Place>", kebele/woreda).
const LOCATION_RE =
  /\b(in|at|near|from)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b|\b(kebele|woreda|sub-?city)\s+[A-Za-z0-9-]+\b/gi;

export function redactPII(input: string): RedactResult {
  let count = 0;

  let text = input.replace(EMAIL_RE, () => {
    count++;
    return '[EMAIL]';
  });

  text = text.replace(PHONE_RE, () => {
    count++;
    return '[PHONE]';
  });

  text = text.replace(ID_RE, () => {
    count++;
    return '[ID]';
  });

  text = text.replace(NAME_INTRO_RE, (_match, prefix: string) => {
    count++;
    return `${prefix} [NAME]`;
  });

  text = text.replace(LOCATION_RE, (_match, prep?: string) => {
    count++;
    return prep ? `${prep} [LOCATION]` : '[LOCATION]';
  });

  return {
    redactedText: text,
    redactedCount: count,
  };
}
