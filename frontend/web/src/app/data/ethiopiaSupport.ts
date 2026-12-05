export type SupportCategory = 'one_stop_center' | 'girls_women_org' | 'helpline';

export type GeoCoords = {
  lat: number;
  lon: number;
};

export type EthiopiaSupportResource = {
  id: string;
  name: string;
  nameAm: string;
  category: SupportCategory;
  city: string;
  region: string;
  phone?: string;
  website?: string;
  languages: string;
  services: string;
  servicesAm: string;
  lat?: number;
  lon?: number;
};

export const ETHIOPIAN_CITIES = [
  { name: 'Addis Ababa', lat: 9.03, lon: 38.74 },
  { name: 'Adama', lat: 8.54, lon: 39.27 },
  { name: 'Hawassa', lat: 7.05, lon: 38.48 },
  { name: 'Bahir Dar', lat: 11.59, lon: 37.39 },
  { name: 'Mekelle', lat: 13.5, lon: 39.47 },
  { name: 'Dire Dawa', lat: 9.6, lon: 41.85 },
  { name: 'Gondar', lat: 12.6, lon: 37.47 },
  { name: 'Jimma', lat: 7.67, lon: 36.83 },
  { name: 'Durame', lat: 7.24, lon: 37.89 },
];

export const ETHIOPIA_SUPPORT_RESOURCES: EthiopiaSupportResource[] = [
  {
    id: 'ewla-7711',
    name: 'EWLA National Toll-Free Helpline (7711)',
    nameAm: 'የኢትዮጵያ የሴቶች ሕግ ባለሙያዎች ማኅበር ነፃ መስመር (7711)',
    category: 'helpline',
    city: 'Addis Ababa & Nationwide',
    region: 'Nationwide',
    phone: '7711',
    website: 'https://www.ewla-et.org',
    languages: 'Amharic, Afaan Oromoo, Tigrinya, English',
    services:
      'Free legal advice, crisis counseling, and referral to local protection and shelters.',
    servicesAm: 'ነፃ የሕግ ምክር፣ የስነ-ልቦና ድጋፍ እና ወደ አቅራቢያ የጥበቃ እና የመጠለያ አገልግሎት ማገናኘት።',
  },
  {
    id: 'mowsa-helpline',
    name: 'Ministry of Women and Social Affairs Helpline',
    nameAm: 'የሴቶችና ማኅበራዊ ጉዳይ ሚኒስቴር የእርዳታ መስመር',
    category: 'helpline',
    city: 'Addis Ababa & Regional Bureaus',
    region: 'Nationwide',
    phone: '+251 11 552 8394',
    languages: 'Amharic, Afaan Oromoo, Tigrinya, Somali, English',
    services:
      'National coordination, social worker support, and referral to regional safe services.',
    servicesAm: 'ሀገር አቀፍ የድጋፍ ማስተባበሪያ፣ የማኅበራዊ ሠራተኛ እገዛ እና ወደ ክልላዊ አገልግሎቶች መምራት።',
  },
  {
    id: 'gandhi-osc',
    name: 'Gandhi Memorial Hospital One-Stop Center',
    nameAm: 'ጋንዲ መታሰቢያ ሆስፒታል የአንድ መስኮት ማዕከል',
    category: 'one_stop_center',
    city: 'Addis Ababa',
    region: 'Addis Ababa',
    phone: '+251 91 972 1145',
    lat: 9.01,
    lon: 38.75,
    languages: 'Amharic, Afaan Oromoo, English',
    services:
      '24/7 confidential medical care (72h PEP & exam), counseling, safe space, and legal desk.',
    servicesAm: 'የ24 ሰዓት ሚስጥራዊ ሕክምና (የ72 ሰዓት መድኃኒት ጨምሮ)፣ የምክር እና የሕግ ድጋፍ በአንድ ጣሪያ ስር።',
  },
  {
    id: 'menelik-osc',
    name: 'Menelik II Referral Hospital One-Stop Center',
    nameAm: 'ዳግማዊ ምኒልክ ሪፈራል ሆስፒታል የአንድ መስኮት ማዕከል',
    category: 'one_stop_center',
    city: 'Addis Ababa (Yeka)',
    region: 'Addis Ababa',
    lat: 9.04,
    lon: 38.77,
    languages: 'Amharic, Afaan Oromoo, English',
    services:
      'Integrated emergency medical treatment, psychosocial counseling, and legal/police linkage.',
    servicesAm: 'የተቀናጀ የድንገተኛ ሕክምና፣ የስነ-ልቦና ምክር እና የሕግ ድጋፍ አገልግሎት።',
  },
  {
    id: 'tirunesh-beijing-osc',
    name: 'Tirunesh Beijing General Hospital One-Stop Center',
    nameAm: 'ጥሩነሽ ቤጂንግ አጠቃላይ ሆስፒታል የአንድ መስኮት ማዕከል',
    category: 'one_stop_center',
    city: 'Addis Ababa (Akaki Kality)',
    region: 'Addis Ababa',
    lat: 8.89,
    lon: 38.78,
    languages: 'Amharic, Afaan Oromoo',
    services:
      'Hospital-based medical care, counseling, and coordinated support in southern Addis Ababa.',
    servicesAm: 'በደቡብ አዲስ አበባ የሆስፒታል ሕክምና፣ የምክር እና የተቀናጀ ድጋፍ አገልግሎት።',
  },
  {
    id: 'adama-osc',
    name: 'Adama Hospital Medical College One-Stop Center',
    nameAm: 'አዳማ ሆስፒታል ሜዲካል ኮሌጅ የአንድ መስኮት ማዕከል',
    category: 'one_stop_center',
    city: 'Adama',
    region: 'Oromia',
    lat: 8.54,
    lon: 39.27,
    languages: 'Afaan Oromoo, Amharic',
    services:
      'Free medical care, psychiatric & psychosocial counseling, and legal support in Oromia.',
    servicesAm: 'በኦሮሚያ ነፃ ሕክምና፣ የስነ-ልቦና ምክር እና የሕግ ድጋፍ።',
  },
  {
    id: 'hawassa-osc',
    name: 'Hawassa University Hospital One-Stop Center',
    nameAm: 'ሀዋሳ ዩኒቨርሲቲ ሆስፒታል የአንድ መስኮት ማዕከል',
    category: 'one_stop_center',
    city: 'Hawassa',
    region: 'Sidama',
    lat: 7.05,
    lon: 38.48,
    languages: 'Sidaamu Afoo, Amharic, English',
    services:
      'Comprehensive emergency medical care, counseling, and regional protection referrals.',
    servicesAm: 'አጠቃላይ የድንገተኛ ሕክምና፣ የምክር አገልግሎት እና የክልል ጥበቃ ማገናኛ።',
  },
  {
    id: 'bahirdar-osc',
    name: 'Felege Hiwot & Tibebe Ghion One-Stop Services',
    nameAm: 'ፈለገ ሕይወት እና ጥበበ ግዮን ሆስፒታሎች የአንድ መስኮት አገልግሎት',
    category: 'one_stop_center',
    city: 'Bahir Dar',
    region: 'Amhara',
    lat: 11.59,
    lon: 37.39,
    languages: 'Amharic, English',
    services:
      'Hospital-based trauma care, medical examination, psychosocial support, and referrals.',
    servicesAm: 'በባህር ዳር የሆስፒታል ሕክምና፣ የስነ-ልቦና ድጋፍ እና የሕግ ማገናኛ።',
  },
  {
    id: 'awsad-shelter',
    name: "AWSAD (Association for Women's Sanctuary & Development)",
    nameAm: 'አውሳድ (የሴቶች መጠለያና ልማት ማኅበር)',
    category: 'girls_women_org',
    city: 'Addis Ababa, Adama, Hawassa & Regional Branches',
    region: 'Nationwide',
    phone: '+251 11 667 2290',
    website: 'https://awsadethiopia.org.et',
    languages: 'Amharic, Afaan Oromoo, Tigrinya, English',
    services:
      'Safe houses and emergency shelters for women & girls, trauma healing, legal & medical help.',
    servicesAm: 'ለሴቶች እና ልጃገረዶች ደህንነቱ የተጠበቀ መጠለያ፣ የስነ-ልቦና ፈውስ፣ የሕግ እና የሕክምና ድጋፍ።',
  },
  {
    id: 'oprifs-girls',
    name: 'OPRIFS (Safe Homes & Girls Protection)',
    nameAm: 'ኦፕሪፍስ (የልጃገረዶች እና ሴቶች ጥበቃ እና መጠለያ)',
    category: 'girls_women_org',
    city: 'Addis Ababa',
    region: 'Addis Ababa',
    phone: '+251 92 378 9200',
    lat: 9.03,
    lon: 38.74,
    website: 'https://oprifs.org.et',
    languages: 'Amharic, Afaan Oromoo, English',
    services:
      'Safe homes, girl-child protection, counseling, education, and community reintegration.',
    servicesAm: 'ለልጃገረዶች እና ሴቶች አስተማማኝ መኖሪያ፣ የምክር አገልግሎት፣ ትምህርት እና ማኅበራዊ ድጋፍ።',
  },
  {
    id: 'fgae-youth',
    name: 'FGAE (Family Guidance Association of Ethiopia)',
    nameAm: 'የኢትዮጵያ ቤተሰብ መምሪያ ማኅበር (FGAE)',
    category: 'girls_women_org',
    city: 'Addis Ababa & Regional Youth Clinics',
    region: 'Nationwide',
    phone: '+251 11 467 2300',
    website: 'https://fgaeet.org',
    languages: 'Amharic, Afaan Oromoo, Tigrinya, English',
    services:
      'Youth-friendly & confidential women’s health clinics, emergency contraception, and counseling.',
    servicesAm: 'ለወጣቶች እና ሴቶች ምቹ እና ሚስጥራዊ የጤና ክሊኒኮች፣ የድንገተኛ ሕክምና እና የምክር አገልግሎት።',
  },
  {
    id: 'kmg-ethiopia',
    name: 'KMG Ethiopia (Women & Girls Empowerment)',
    nameAm: 'ኬኤምጂ ኢትዮጵያ (የሴቶችና ልጃገረዶች ድጋፍ)',
    category: 'girls_women_org',
    city: 'Durame & Addis Ababa',
    region: 'Central Ethiopia / Nationwide',
    phone: '+251 91 250 1833',
    lat: 7.24,
    lon: 37.89,
    website: 'https://kmgethiopia.org',
    languages: 'Amharic, Kambaatissa, English',
    services:
      'Protection against harmful practices, community support, and girls’ education & care.',
    servicesAm: 'ከጎጂ ልማዳዊ ድርጊቶች ጥበቃ፣ የማኅበረሰብ ድጋፍ እና የልጃገረዶች ትምህርትና እንክብካቤ።',
  },
  {
    id: 'ewla-legal',
    name: 'EWLA Legal Aid Offices',
    nameAm: 'የኢትዮጵያ የሴቶች ሕግ ባለሙያዎች ማኅበር ቢሮዎች',
    category: 'girls_women_org',
    city: 'Addis Ababa & Regional Chapters',
    region: 'Nationwide',
    phone: '+251 11 619 8020',
    website: 'https://www.ewla-et.org',
    languages: 'Amharic, Afaan Oromoo, Tigrinya, English',
    services:
      'Free legal representation, court accompaniment, and rights protection for women & girls.',
    servicesAm: 'ነፃ የሕግ ውክልና፣ የፍርድ ቤት ክትትል እና የሴቶችና ልጃገረዶች መብት ጥበቃ።',
  },
  {
    id: 'setaweet',
    name: 'Setaweet Movement',
    nameAm: 'ሴታዊት ንቅናቄ',
    category: 'girls_women_org',
    city: 'Addis Ababa',
    region: 'Addis Ababa',
    lat: 9.03,
    lon: 38.74,
    website: 'https://setaweet.com',
    languages: 'Amharic, English',
    services: 'Psychosocial support circles, survivor-centered advocacy, and women’s empowerment.',
    servicesAm: 'የስነ-ልቦና ድጋፍ፣ የሴቶች መብት ጥበቃ እና የማኅበረሰብ ትምህርት።',
  },
];

function haversineKm(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return Math.round(2 * r * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function detectTimezoneLocation(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === 'Africa/Addis_Ababa') {
      return 'Addis Ababa, Ethiopia';
    }
  } catch {
    // Ignore Intl errors
  }
  return 'Ethiopia';
}

export function nearestEthiopianCityName(coords: GeoCoords): string {
  let closest = ETHIOPIAN_CITIES[0]!;
  let minDist = Infinity;
  for (const city of ETHIOPIAN_CITIES) {
    const d = haversineKm(coords, city);
    if (d < minDist) {
      minDist = d;
      closest = city;
    }
  }
  return closest.name;
}

export type NearestSupportMatch = {
  resource: EthiopiaSupportResource;
  cityLabel: string;
  distanceKm: number | null;
  matchedBy: 'gps' | 'text' | 'default';
};

export function findNearestSupportResource({
  coords,
  locationText,
  requirePhone = false,
  category,
}: {
  coords?: GeoCoords | null | undefined;
  locationText?: string | undefined;
  requirePhone?: boolean | undefined;
  category?: SupportCategory | undefined;
}): NearestSupportMatch {
  const pool = ETHIOPIA_SUPPORT_RESOURCES.filter((item) => {
    if (requirePhone && !item.phone) return false;
    if (category && item.category !== category) return false;
    return true;
  });

  if (coords) {
    let best: EthiopiaSupportResource | null = null;
    let bestKm = Infinity;
    for (const item of pool) {
      if (item.lat === undefined || item.lon === undefined) continue;
      const km = haversineKm(coords, { lat: item.lat, lon: item.lon });
      if (km < bestKm) {
        bestKm = km;
        best = item;
      }
    }
    if (best) {
      return {
        resource: best,
        cityLabel: nearestEthiopianCityName(coords),
        distanceKm: bestKm,
        matchedBy: 'gps',
      };
    }
  }

  const lower = (locationText ?? '').toLowerCase();
  if (lower) {
    const textMatch = pool.find((item) => {
      const cityWords = item.city
        .toLowerCase()
        .split(/[,&()]/)[0]
        ?.trim();
      return (
        Boolean(cityWords && lower.includes(cityWords)) || lower.includes(item.region.toLowerCase())
      );
    });
    if (textMatch) {
      return {
        resource: textMatch,
        cityLabel: textMatch.city,
        distanceKm: null,
        matchedBy: 'text',
      };
    }
  }

  const fallback =
    pool.find((r) => r.id === 'gandhi-osc') ?? pool[0] ?? ETHIOPIA_SUPPORT_RESOURCES[0]!;
  return {
    resource: fallback,
    cityLabel: fallback.city,
    distanceKm: null,
    matchedBy: 'default',
  };
}
