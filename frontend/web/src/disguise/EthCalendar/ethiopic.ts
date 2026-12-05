export type CalendarMode = 'gregorian' | 'ethiopian';
export type UiLanguage = 'en' | 'am';

export type EthiopicDate = {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (1..5 or 6 for Pagume)
};

export const GREGORIAN_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const GREGORIAN_MONTHS_AM = [
  'ጃንዋሪ',
  'ፌብሩዋሪ',
  'ማርች',
  'ኤፕሪል',
  'ሜይ',
  'ጁን',
  'ጁላይ',
  'ኦገስት',
  'ሴፕቴምበር',
  'ኦክቶበር',
  'ኖቬምበር',
  'ዲሴምበር',
];

export const ETHIOPIC_MONTHS_EN = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miazia',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
];

export const ETHIOPIC_MONTHS_AM = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜን',
];

export const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_AM = ['እሑድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'];

export const FULL_WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const FULL_WEEKDAYS_AM = ['እሑድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'];

const ETHIOPIC_EPOCH_JDN = 1724221; // JDN of Meskerem 1, 1 EC (Aug 29, 8 CE Julian)

export function isEthiopianLeapYear(ethYear: number): boolean {
  return ((ethYear % 4) + 4) % 4 === 3;
}

export function ethiopianMonthDays(ethYear: number, ethMonth: number): number {
  if (ethMonth >= 1 && ethMonth <= 12) return 30;
  return isEthiopianLeapYear(ethYear) ? 6 : 5;
}

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function jdnToEthiopian(jdn: number): EthiopicDate {
  const r = (((jdn - ETHIOPIC_EPOCH_JDN) % 1461) + 1461) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - ETHIOPIC_EPOCH_JDN) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460) +
    1;
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function ethiopianToJdn(year: number, month: number, day: number): number {
  return (
    ETHIOPIC_EPOCH_JDN + 365 * (year - 1) + Math.floor(year / 4) + 30 * (month - 1) + (day - 1)
  );
}

export function toEthiopicDate(date: Date): EthiopicDate {
  return jdnToEthiopian(gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate()));
}

export function fromEthiopicDate(eth: EthiopicDate): Date {
  const g = jdnToGregorian(ethiopianToJdn(eth.year, eth.month, eth.day));
  return new Date(g.year, g.month - 1, g.day);
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [yStr, mStr, dStr] = key.split('-');
  return new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
}

export function addDaysToKey(key: string, offset: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + offset);
  return toDateKey(d);
}

export function diffDaysKeys(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

const ETHIOPIC_NUMERALS: Record<number, string> = {
  1: '፩',
  2: '፪',
  3: '፫',
  4: '፬',
  5: '፭',
  6: '፮',
  7: '፯',
  8: '፰',
  9: '፱',
  10: '፲',
  11: '፲፩',
  12: '፲፪',
  13: '፲፫',
  14: '፲፬',
  15: '፲፭',
  16: '፲፮',
  17: '፲፯',
  18: '፲፰',
  19: '፲፱',
  20: '፳',
  21: '፳፩',
  22: '፳፪',
  23: '፳፫',
  24: '፳፬',
  25: '፳፭',
  26: '፳፮',
  27: '፳፯',
  28: '፳፰',
  29: '፳፱',
  30: '፴',
  31: '፴፩',
};

export function toEthiopicNumeral(value: number): string {
  return ETHIOPIC_NUMERALS[value] ?? String(value);
}

export function formatDualDateSubtitle(date: Date, lang: UiLanguage): string {
  const eth = toEthiopicDate(date);
  const gMonth =
    lang === 'am' ? GREGORIAN_MONTHS_AM[date.getMonth()] : GREGORIAN_MONTHS_EN[date.getMonth()];
  const eMonth =
    lang === 'am' ? ETHIOPIC_MONTHS_AM[eth.month - 1] : ETHIOPIC_MONTHS_EN[eth.month - 1];
  return `${gMonth} ${date.getDate()}, ${date.getFullYear()} · ${eMonth} ${eth.day}, ${eth.year}`;
}
