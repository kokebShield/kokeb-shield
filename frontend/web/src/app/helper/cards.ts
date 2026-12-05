export type SupportCardId =
  | 'how_it_works'
  | 'feel_safe'
  | 'health_care'
  | 'know_rights'
  | 'find_help'
  | 'protect_info'
  | 'phone_safety'
  | 'help_someone';

export type SupportCardIcon =
  'compass' | 'shield' | 'heart_pulse' | 'scale' | 'users' | 'lock' | 'smartphone' | 'hand_heart';

export type SupportCardNavTarget = 'care' | 'directory' | 'rights' | 'vault' | 'passport' | 'more';

export interface LocalizedCardBody {
  responseParagraphs: string[];
  nextSteps: string[];
  navLabel?: string;
  secondaryNavLabel?: string;
}

export interface SupportWelcomeCard {
  id: SupportCardId;
  icon: SupportCardIcon;
  titleKey: string;
  summaryKey: string;
  title: string;
  summary: string;
  responseParagraphs: string[];
  nextSteps: string[];
  navTarget?: SupportCardNavTarget;
  navLabel?: string;
  secondaryNavTarget?: SupportCardNavTarget;
  secondaryNavLabel?: string;
  am?: LocalizedCardBody;
}

export const WELCOME_MESSAGE =
  "Hello. I'm here to help you understand your options, find support and learn how to use Safe Path.\n\nYou don't have to explain everything at once. You can type or speak in your preferred language. You decide what you want to share.";

export const SUPPORT_WELCOME_CARDS: SupportCardId extends string ? SupportWelcomeCard[] : never = [
  {
    id: 'how_it_works',
    icon: 'compass',
    titleKey: 'helper.cards.how_it_works.title',
    summaryKey: 'helper.cards.how_it_works.summary',
    title: 'How Safe Path works',
    summary: 'Learn what Safe Path does, how privacy works, and how to use each tool.',
    responseParagraphs: [
      'Safe Path opens behind a disguised calendar interface (Cycle Care) and only unlocks this protected area when you enter your passcode. Pressing Esc or Exit returns you to the disguise.',
      'Help Chat runs on-device rules first to understand your message and route you to reviewed cards. Optional server AI is only used if enabled, and personal details are scrubbed before any server call. Server-transmitted reports or AI requests leave your device, while encrypted vault notes stay in local browser storage.',
      'You can also use the 72-hour care guide, browse the support directory, generate a Tell-once passport (6-character code, 24h expiry, consent scopes), save an encrypted evidence note, or read rights and digital safety cards.',
    ],
    nextSteps: [
      'Type or speak a short question below, or tap any of the 8 cards.',
      'Use Talk to a person / Support anytime to see real organizations and helplines.',
    ],
    navTarget: 'more',
    navLabel: 'Open tools & privacy details',
    am: {
      responseParagraphs: [
        'Safe Path በተሸፈነ የቀን መቁጠሪያ ገጽ (Cycle Care) ጀርባ ይከፈታል፤ ይህን የተጠበቀ ክፍል የሚከፍተው የይለፍ ቁጥርዎን ሲያስገቡ ብቻ ነው። Esc ወይም ውጣ የሚለውን ሲጫኑ ወደ ተሸፈነው ገጽ ይመለሳል።',
        'የእገዛ ውይይት መጀመሪያ በመሳሪያው ላይ ያሉ ህጎችን በመጠቀም መልዕክትዎን ይረዳል እና ወደ ተገመገሙ ካርዶች ይመራዎታል። ተጨማሪ የሰርቨር AI ጥቅም ላይ የሚውለው ከተፈቀደ ብቻ ሲሆን ከመላኩ በፊት የግል መረጃዎች ይጸዳሉ። ወደ ሰርቨር የሚላኩ ሪፖርቶች ከመሳሪያው ይወጣሉ፤ የተመሰጠሩ የማስረጃ ማስታወሻዎች ግን በመሳሪያዎ ውስጥ ይቆያሉ።',
        'እንዲሁም የ72 ሰዓት የእንክብካቤ መመሪያን፣ የድጋፍ ማውጫን፣ Tell-once Passport (ባለ 6 ቁምፊ ኮድ፣ በ24 ሰዓት የሚያበቃ)፣ የተመሰጠረ የማስረጃ ማስቀመጫ እና የመብትና የዲጂታል ደህንነት ካርዶችን መጠቀም ይችላሉ።',
      ],
      nextSteps: [
        'ከታች አጭር ጥያቄ ይጻፉ ወይም ይናገሩ፣ ወይም ከ8ቱ ካርዶች አንዱን ይንኩ።',
        'እውነተኛ ድርጅቶችን እና የእርዳታ መስመሮችን ለማየት በማንኛውም ጊዜ ድጋፍ / ከሰው ጋር ተነጋገር የሚለውን ይጠቀሙ።',
      ],
      navLabel: 'መሳሪያዎችን እና የግላዊነት ዝርዝሮችን ክፈት',
    },
  },
  {
    id: 'feel_safe',
    icon: 'shield',
    titleKey: 'helper.cards.feel_safe.title',
    summaryKey: 'helper.cards.feel_safe.summary',
    title: 'I need to feel safe',
    summary: 'Explore immediate safety options at your own pace, without pressure.',
    responseParagraphs: [
      'Is it safe for you to continue chatting right now? If someone is nearby or monitoring your screen, you can press Esc or Exit at any time.',
      'Every situation is different—only you know what is safest in your home and community. You do not have to confront anyone or leave immediately if that would put you at greater risk.',
      'If you can, consider thinking of a trusted person, a nearby public place, or calling a confidential helpline such as EWLA (7711) when it is safe.',
    ],
    nextSteps: [
      'Tell me if you are in immediate danger right now so I can prioritize helplines.',
      'Browse confidential shelters and helplines in the Support directory.',
    ],
    navTarget: 'directory',
    navLabel: 'Find immediate human support',
    am: {
      responseParagraphs: [
        'አሁን ውይይቱን መቀጠል ለእርስዎ ደህና ነው? አቅራቢያዎ ሰው ካለ ወይም ስክሪንዎን የሚያይ ካለ በማንኛውም ጊዜ Esc ወይም ውጣ የሚለውን መጫን ይችላሉ።',
        'እያንዳንዱ ሁኔታ የተለያየ ነው—በቤትዎ እና በአካባቢዎ በጣም ደህንነቱ የተጠበቀው ምን እንደሆነ የሚያውቁት እርስዎ ብቻ ነዎት። ለበለጠ አደጋ የሚያጋልጥ ከሆነ ማንንም መጋፈጥ ወይም ወዲያውኑ መውጣት አይጠበቅብዎትም።',
        'ከቻሉ እና ደህና ሲሆን የሚያምኑትን ሰው፣ አቅራቢያ ያለ የህዝብ ቦታ ወይም እንደ EWLA (7711) ያለ ሚስጥራዊ የእርዳታ መስመር መደወልን ያስቡ።',
      ],
      nextSteps: [
        'አሁን አስቸኳይ አደጋ ላይ ከሆኑ ይንገሩኝ እና የእርዳታ መስመሮችን ቅድሚያ እንድሰጥ።',
        'በድጋፍ ማውጫው ውስጥ ሚስጥራዊ መጠለያዎችን እና የእርዳታ መስመሮችን ይመልከቱ።',
      ],
      navLabel: 'አስቸኳይ የሰው ድጋፍ ያግኙ',
    },
  },
  {
    id: 'health_care',
    icon: 'heart_pulse',
    titleKey: 'helper.cards.health_care.title',
    summaryKey: 'helper.cards.health_care.summary',
    title: 'Health and medical care',
    summary: 'Understand the 72-hour care guide, wash/preserve choices, and clinics.',
    responseParagraphs: [
      'Timely medical care can help with physical injuries, infection prevention, emergency contraception, and emotional support. The 72-hour guide helps you see what care options are often most time-sensitive.',
      '72 hours is NOT a deadline after which care or support becomes useless—medical and psychosocial support are still available after 72 hours.',
      'In the 72-hour care screen, the wash/preserve checklist is completely your choice. Seeking medical attention is important even if preserving evidence is not a priority for you.',
    ],
    nextSteps: [
      'Open the 72-hour Care guide to view the time-window clock and optional checklist.',
      'Look up hospital One-Stop Centers in the Support directory.',
    ],
    navTarget: 'care',
    navLabel: 'Open 72-hour Care guide',
    secondaryNavTarget: 'directory',
    secondaryNavLabel: 'Find a One-Stop Center',
    am: {
      responseParagraphs: [
        'በጊዜ የተደረገ የህክምና እንክብካቤ ለአካላዊ ጉዳት፣ ለኢንፌክሽን መከላከያ፣ ለድንገተኛ እርግዝና መከላከያ እና ለስሜታዊ ድጋፍ ይረዳል። የ72 ሰዓት መመሪያው በጊዜ ላይ የተመሰረቱ የህክምና አማራጮችን ለማየት ይረዳዎታል።',
        '72 ሰዓት ከዚያ በኋላ እንክብካቤ ወይም ድጋፍ ዋጋ የለውም ማለት አይደለም—ከ72 ሰዓት በኋላም የህክምና እና የስነ-ልቦና ድጋፍ ሁልጊዜ ይገኛል።',
        'በ72 ሰዓት እንክብካቤ ገጽ ውስጥ ያለው የመታጠብ/ማስረጃ የመጠበቅ ዝርዝር ሙሉ በሙሉ የእርስዎ ምርጫ ነው። ማስረጃ መጠበቅ ቅድሚያዎ ባይሆንም የህክምና እርዳታ ማግኘት አስፈላጊ ነው።',
      ],
      nextSteps: [
        'የጊዜ ሰዓቱን እና አማራጭ ዝርዝሩን ለማየት የ72 ሰዓት እንክብካቤ መመሪያን ይክፈቱ።',
        'በድጋፍ ማውጫው ውስጥ የሆስፒታል One-Stop ማዕከላትን ይፈልጉ።',
      ],
      navLabel: 'የ72 ሰዓት እንክብካቤ መመሪያን ክፈት',
      secondaryNavLabel: 'One-Stop ማዕከል ፈልግ',
    },
  },
  {
    id: 'know_rights',
    icon: 'scale',
    titleKey: 'helper.cards.know_rights.title',
    summaryKey: 'helper.cards.know_rights.summary',
    title: 'Know my rights',
    summary: 'Plain-language information on support and reporting options.',
    responseParagraphs: [
      'You have choices about whether, when, and how to seek health care, legal aid, or police support. Safe Path is not a lawyer and cannot give legal rulings, but we share plain-language information so you know what to expect.',
      'In Ethiopia, free legal aid and guidance on reporting options are available through organizations such as EWLA (7711) before you make any formal decision.',
    ],
    nextSteps: [
      'Read the Rights cards (marked with review status where legal-officer confirmation is pending).',
      'Connect with free legal aid in the Support directory.',
    ],
    navTarget: 'rights',
    navLabel: 'Read Rights & options',
    secondaryNavTarget: 'directory',
    secondaryNavLabel: 'Find legal aid',
    am: {
      responseParagraphs: [
        'የህክምና፣ የህግ ድጋፍ ወይም የፖሊስ ድጋፍ መጠየቅ ይፈልጉ እንደሆነ፣ መቼ እና እንዴት እንደሚጠይቁ የመምረጥ መብት አለዎት። Safe Path ጠበቃ አይደለም እና የህግ ውሳኔ አይሰጥም፤ ነገር ግን ምን እንደሚጠብቁ በቀላል ቋንቋ መረጃ ያካፍላል።',
        'በኢትዮጵያ መደበኛ ውሳኔ ከመወሰንዎ በፊት እንደ EWLA (7711) ባሉ ድርጅቶች በኩል ነጻ የህግ ድጋፍ እና የሪፖርት አማራጮች ምክር ማግኘት ይችላሉ።',
      ],
      nextSteps: ['የመብቶች ካርዶችን ያንብቡ።', 'በድጋፍ ማውጫው ውስጥ ከነጻ የህግ ድጋፍ ጋር ይገናኙ።'],
      navLabel: 'መብቶችን እና አማራጮችን ያንብቡ',
      secondaryNavLabel: 'የህግ ድጋፍ ፈልግ',
    },
  },
  {
    id: 'find_help',
    icon: 'users',
    titleKey: 'helper.cards.find_help.title',
    summaryKey: 'helper.cards.find_help.summary',
    title: 'Find someone to help',
    summary: 'Browse healthcare, legal aid, shelters, counselling, and helplines.',
    responseParagraphs: [
      'You can explore support organizations in Ethiopia filtered by region and category—including hospital One-Stop Centers, shelters, legal aid, counselling, and helplines.',
      'Where a listing is synthetic or still awaiting verification, it is clearly marked so you know what has been confirmed.',
    ],
    nextSteps: ['Open the Support directory to filter by region and service type.'],
    navTarget: 'directory',
    navLabel: 'Open Support directory',
    am: {
      responseParagraphs: [
        'በኢትዮጵያ ያሉ የድጋፍ ድርጅቶችን በክልል እና በአገልግሎት ዓይነት (የሆስፒታል One-Stop ማዕከላት፣ መጠለያዎች፣ የህግ ድጋፍ፣ የምክር አገልግሎት እና የእርዳታ መስመሮች) መፈለግ ይችላሉ።',
        'ማረጋገጫ የሚጠብቁ ወይም የሙከራ ዝርዝሮች በግልጽ ተለይተው ተመልክተዋል።',
      ],
      nextSteps: ['በክልል እና በአገልግሎት ዓይነት ለመምረጥ የድጋፍ ማውጫውን ይክፈቱ።'],
      navLabel: 'የድጋፍ ማውጫውን ክፈት',
    },
  },
  {
    id: 'protect_info',
    icon: 'lock',
    titleKey: 'helper.cards.protect_info.title',
    summaryKey: 'helper.cards.protect_info.summary',
    title: 'Protect my information',
    summary: 'Understand the Evidence Vault, Tell-once Passport, and what stays local.',
    responseParagraphs: [
      'You control whether to create or share a record—Safe Path never uploads your private notes automatically.',
      'The Evidence Vault encrypts notes on your own device using your passphrase, and can generate a local SHA-256 hash receipt without uploading anything.',
      'If you choose to share information with a service, the Tell-once Passport creates a 6-character code with granular consent scopes and a 24-hour expiry (and can be revoked). Reports you copy or send to a server leave your device.',
    ],
    nextSteps: [
      'Open the Evidence Vault to store a locally encrypted note.',
      'Open Tell-once Passport to see how consented, expiring referral codes work.',
    ],
    navTarget: 'vault',
    navLabel: 'Open Evidence Vault',
    secondaryNavTarget: 'passport',
    secondaryNavLabel: 'Open Tell-once Passport',
    am: {
      responseParagraphs: [
        'መዝገብ መፍጠር ወይም ማጋራት ይፈልጉ እንደሆነ እርስዎ ይቆጣጠራሉ—Safe Path የግል ማስታወሻዎችዎን በራሱ ወደ ሰርቨር አይጭንም።',
        'የማስረጃ ማስቀመጫው (Evidence Vault) ማስታወሻዎችን በራስዎ መሳሪያ ላይ በይለፍ ቃልዎ ይመሰጥራል እና ምንም ነገር ሳይጭን በመሳሪያው ላይ SHA-256 ማረጋገጫ ኮድ ሊፈጥር ይችላል።',
        'መረጃ ለአገልግሎት ለማጋራት ከመረጡ Tell-once Passport በ24 ሰዓት የሚያበቃ ባለ 6 ቁምፊ ኮድ ይፈጥራል (እና መሰረዝ ይችላል)። ወደ ሰርቨር የሚልኳቸው ሪፖርቶች ከመሳሪያዎ ይወጣሉ።',
      ],
      nextSteps: [
        'በመሳሪያው ላይ የተመሰጠረ ማስታወሻ ለማስቀመጥ Evidence Vault ይክፈቱ።',
        'በፈቃድ ላይ የተመሰረቱ ኮዶች እንዴት እንደሚሰሩ ለማየት Tell-once Passport ይክፈቱ።',
      ],
      navLabel: 'Evidence Vault ክፈት',
      secondaryNavLabel: 'Tell-once Passport ክፈት',
    },
  },
  {
    id: 'phone_safety',
    icon: 'smartphone',
    titleKey: 'helper.cards.phone_safety.title',
    summaryKey: 'helper.cards.phone_safety.summary',
    title: "My phone isn't safe",
    summary: 'Practical digital safety for devices, accounts, and location sharing.',
    responseParagraphs: [
      'If someone may be checking your phone, messages, or accounts, sudden changes (like deleting everything or turning off tracking abruptly) can sometimes raise suspicion—choose only steps that feel safe.',
      'Practical areas to review when you are in a safer moment: account passwords and recovery emails, suspicious apps or linked devices, location-sharing settings, social media privacy, and safer browsing.',
      'Safe Path does not silently request your GPS location; location is only used if you explicitly choose to share or enter it.',
    ],
    nextSteps: [
      'Read the Digital Safety & Tech-Facilitated Abuse cards.',
      'Press Esc anytime to return to the Cycle Care disguise.',
    ],
    navTarget: 'rights',
    navLabel: 'Open Digital Safety cards',
    am: {
      responseParagraphs: [
        'አንድ ሰው ስልክዎን፣ መልዕክቶችዎን ወይም አካውንቶችዎን የሚያይ ከሆነ ድንገተኛ ለውጦች (ሁሉንም ነገር መሰረዝ ወይም መከታተያን በድንገት ማጥፋት) አንዳንዴ ጥርጣሬ ሊፈጥሩ ይችላሉ—ደህና የሚሰማዎትን እርምጃ ብቻ ይምረጡ።',
        'ደህና በሆነ ጊዜ መገምገም የሚገባቸው ነገሮች፦ የአካውንት የይለፍ ቃሎች፣ አጠራጣሪ አፕሊኬሽኖች፣ የአካባቢ መጋራት (Location) ቅንብሮች እና የማህበራዊ ሚዲያ ግላዊነት።',
        'Safe Path የGPS አካባቢዎን በድብቅ አይጠይቅም፤ አካባቢ ጥቅም ላይ የሚውለው እርስዎ በግልጽ ሲፈቅዱ ብቻ ነው።',
      ],
      nextSteps: ['የዲጂታል ደህንነት ካርዶችን ያንብቡ።', 'ወደ Cycle Care ሽፋን ለመመለስ በማንኛውም ጊዜ Esc ይጫኑ።'],
      navLabel: 'የዲጂታል ደህንነት ካርዶችን ክፈት',
    },
  },
  {
    id: 'help_someone',
    icon: 'hand_heart',
    titleKey: 'helper.cards.help_someone.title',
    summaryKey: 'helper.cards.help_someone.summary',
    title: 'Help someone I care about',
    summary: 'How to support a friend or family member without pressure or judgment.',
    responseParagraphs: [
      'Listen calmly without judging, interrupting, or blaming her for what happened. Let her know you believe her and that she is not alone.',
      'Respect her decisions—never pressure her to report, confront someone, or leave before she feels ready. Ask how you can help practically (such as offering a quiet place to talk, childcare, or helping her look up a clinic or helpline).',
      'Protect her privacy: do not share her story or location with others without her explicit permission.',
    ],
    nextSteps: [
      'Browse the Support directory together if she wants to see local services.',
      'Remember you can both call 7711 (EWLA) for confidential guidance.',
    ],
    navTarget: 'directory',
    navLabel: 'Browse Support directory',
    am: {
      responseParagraphs: [
        'ያለ ፍርድ፣ ሳያቋርጡ እና ሳይወቅሱ በእርጋታ ያዳምጧት። እንደሚያምኗት እና ብቻዋን እንዳልሆነች ያሳውቋት።',
        'ውሳኔዎቿን ያክብሩ—ዝግጁ ከመሆኗ በፊት ሪፖርት እንድታደርግ፣ እንድትጋፈጥ ወይም እንድትወጣ በፍጹም አይጫኗት። በተግባር እንዴት መርዳት እንደሚችሉ ይጠይቋት።',
        'ግላዊነቷን ይጠብቁ፦ ያለ እሷ ግልጽ ፈቃድ ታሪኳን ወይም ያለችበትን ቦታ ለሌሎች አያጋሩ።',
      ],
      nextSteps: [
        'የአካባቢ አገልግሎቶችን ማየት ከፈለገች የድጋፍ ማውጫውን አብረው ይመልከቱ።',
        'ለሚስጥራዊ ምክር 7711 (EWLA) መደወል እንደሚችሉ ያስታውሱ።',
      ],
      navLabel: 'የድጋፍ ማውጫውን ይመልከቱ',
    },
  },
];

export function getCardLocalizedContent(
  card: SupportWelcomeCard,
  language: string,
): LocalizedCardBody {
  if (language === 'am' && card.am) {
    return card.am;
  }
  return {
    responseParagraphs: card.responseParagraphs,
    nextSteps: card.nextSteps,
    ...(card.navLabel ? { navLabel: card.navLabel } : {}),
    ...(card.secondaryNavLabel ? { secondaryNavLabel: card.secondaryNavLabel } : {}),
  };
}

const CATALOG_ID_TO_WELCOME_CARD: Record<string, SupportCardId> = {
  'plan-step-safe-space-01': 'feel_safe',
  'care-sv-window-01': 'health_care',
  'glossary-pep-01': 'health_care',
  'glossary-osc-01': 'health_care',
  'script-clinic-01': 'health_care',
  'rights-reporting-01': 'know_rights',
  'path-legal-aid-01': 'know_rights',
  'script-police-01': 'know_rights',
  'script-hotline-01': 'find_help',
  'path-health-first-01': 'find_help',
  'friction-cost-transport-01': 'find_help',
  'friction-privacy-02': 'protect_info',
  'tech-abuse-monitoring-01': 'phone_safety',
  'script-friend-01': 'help_someone',
};

export function findMatchingSupportCard(
  text: string,
  contentIds: string[] = [],
  category?: string,
): SupportWelcomeCard | undefined {
  const lower = text.toLowerCase();
  if (
    /how\s+safe\s*path\s+works|how\s+does\s+(this|safe\s*path)\s+work|safe path እንዴት|እንዴት ይሰራል/.test(
      lower,
    )
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'how_it_works');
  }
  if (
    /need\s+to\s+feel\s+safe|feel\s+safe|immediate\s+safety|ደህንነት\s+እንዲሰማኝ|ደህና\s+አይደለሁም|አስቸኳይ\s+ደህንነት/.test(
      lower,
    )
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'feel_safe');
  }
  if (
    /health\s+and\s+medical|medical\s+care|72[\s-]?hour|clinic|pep\b|ጤና|ህክምና|የ72\s*ሰዓት/.test(lower)
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'health_care');
  }
  if (
    /know\s+my\s+rights|my\s+rights|legal\s+aid|reporting\s+options|መብቶቼ|መብት|የህግ\s+ድጋፍ/.test(lower)
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'know_rights');
  }
  if (
    /find\s+someone\s+to\s+help|counsel|shelter|support\s+center|helpline|7711|የሚረዳኝ\s+ሰው|መጠለያ|የምክር|እርዳታ\s+መስመር/.test(
      lower,
    )
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'find_help');
  }
  if (
    /protect\s+my\s+information|evidence\s+vault|tell[\s-]?once|passport|privacy|መረጃዬን\s+መጠበቅ|ማስረጃ/.test(
      lower,
    )
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'protect_info');
  }
  if (
    /phone\s+isn.?t\s+safe|phone\s+safe|tracking|spyware|monitoring|ስልኬ\s+ደህና|ስልክ\s+ክትትል/.test(
      lower,
    )
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'phone_safety');
  }
  if (
    /help\s+someone\s+i\s+care|support\s+a\s+friend|my\s+friend|my\s+sister|የምወደውን\s+ሰው|ጓደኛዬን/.test(
      lower,
    )
  ) {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'help_someone');
  }
  for (const cid of contentIds) {
    const mappedId = CATALOG_ID_TO_WELCOME_CARD[cid];
    if (mappedId) {
      return SUPPORT_WELCOME_CARDS.find((c) => c.id === mappedId);
    }
  }
  if (category === 'tech_facilitated') {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'phone_safety');
  }
  if (category === 'sexual') {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'health_care');
  }
  if (category === 'physical' || category === 'child_safety' || category === 'trafficking') {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'feel_safe');
  }
  if (category === 'psychological' || category === 'economic' || category === 'harmful_practice') {
    return SUPPORT_WELCOME_CARDS.find((c) => c.id === 'find_help');
  }
  return undefined;
}
