import type { AnalyzeMessageResult } from '@safe-path/nlp';
import type { Language } from '@safe-path/shared';
import type { SituationSummary } from './situationSummary.js';

export interface RulesReplyResult {
  variantId: string;
  reply: string;
  followUpQuestion: string | null;
  questionKey?: string;
  contentIds: string[];
  actions: Array<'care' | 'support' | 'more' | 'safety_plan' | 'vault' | 'rights'>;
  showOptionalTopics: boolean;
}

interface Variant {
  id: string;
  en: string;
  am: string;
  followUpEn: string | null;
  followUpAm: string | null;
  questionKey?: string;
  contentIds: string[];
  actions: Array<'care' | 'support' | 'more' | 'safety_plan' | 'vault' | 'rights'>;
  showOptionalTopics?: boolean;
}

type TopicBucket =
  | 'ethiopian_rights'
  | 'divorce_custody'
  | 'workplace_school'
  | 'physical'
  | 'sexual'
  | 'economic'
  | 'psychological'
  | 'tech_facilitated'
  | 'harmful_practice'
  | 'unsure_if_abuse'
  | 'just_talk'
  | 'off_topic'
  | 'unknown';

const VARIANTS: Record<TopicBucket, Variant[]> = {
  ethiopian_rights: [
    {
      id: 'rights-1',
      en: 'Asking what Ethiopian law says about your rights is a strong step. I am not a lawyer, but under Ethiopian law (including the FDRE Constitution, Revised Family Code, and Criminal Code), women have equal rights in marriage and property, and physical, sexual, and domestic abuse are illegal. You can explore plain-language Ethiopian laws in the Rights section or speak with EWLA free legal aid.',
      am: 'ስለ ኢትዮጵያ ህግ እና የሴቶች መብቶች መጠየቅዎ ጥሩ እርምጃ ነው። እኔ ጠበቃ ባልሆንም በኢትዮጵያ ህግ (ህገ መንግስቱ፣ የተሻሻለው የቤተሰብ ህግ እና የወንጀል ህግ) ሴቶች በጋብቻና በንብረት እኩል መብት አላቸው፤ እንዲሁም የቤት ውስጥ፣ የአካልና የወሲብ ጥቃት በህግ የተከለከሉ ናቸው። በመብቶች ክፍል ውስጥ ዝርዝር መረጃ ማየት ወይም ከEWLA ነጻ የህግ ምክር ማግኘት ይችላሉ።',
      followUpEn:
        'Would you like to look at specific rights—like marriage and divorce, workplace protection, or reporting options?',
      followUpAm: 'የትኛውን መብት ማየት ይፈልጋሉ—የጋብቻና ፍቺ፣ የስራ ቦታ ጥበቃ፣ ወይም ሪፖርት ስለማድረግ?',
      questionKey: 'rights_area',
      contentIds: ['path-legal-aid-01', 'rights-reporting-01'],
      actions: ['rights', 'support'],
    },
    {
      id: 'rights-2',
      en: 'Under Ethiopian law, you do not have to file a police report just to get medical care or free legal advice. Organizations like EWLA can explain your legal options confidentially before you decide anything.',
      am: 'በኢትዮጵያ ህግ የህክምና እርዳታ ወይም ነጻ የህግ ምክር ለማግኘት መጀመሪያ ፖሊስ ጋር ማመልከት አይጠበቅብዎትም። እንደ EWLA ያሉ ድርጅቶች ምንም ውሳኔ ከመውሰድዎ በፊት አማራጮችዎን በሚስጥር ያስረዱዎታል።',
      followUpEn: 'Would you like to see the Rights guide or talk with a legal aid counselor?',
      followUpAm: 'የመብቶች መመሪያውን ማየት ወይም ከህግ አማካሪ ጋር መነጋገር ይፈልጋሉ?',
      questionKey: 'rights_next',
      contentIds: ['path-legal-aid-01', 'path-health-first-01'],
      actions: ['rights', 'support'],
    },
  ],
  divorce_custody: [
    {
      id: 'divorce-1',
      en: 'Questions about divorce, property, and children can feel overwhelming, especially when you are worried about safety. Under Ethiopia’s Revised Family Code, spouses have equal rights to common property and child custody decisions prioritize the child’s best interest.',
      am: 'ስለ ፍቺ፣ ንብረት እና ልጆች ማሰብ ከባድ ሊሆን ይችላል። በኢትዮጵያ የተሻሻለው የቤተሰብ ህግ መሰረት ባልና ሚስት በጋራ ንብረት ላይ እኩል መብት አላቸው፤ የልጆች አስተዳደግ ውሳኔም የልጁን ጥቅም ቅድሚያ ይሰጣል።',
      followUpEn:
        'Are children involved, and would you like free legal guidance before taking any step?',
      followUpAm: 'ልጆች አሉ ወይ? ማንኛውንም እርምጃ ከመውሰድዎ በፊት ነጻ የህግ ምክር ይፈልጋሉ?',
      questionKey: 'children_involved',
      contentIds: ['path-legal-aid-01'],
      actions: ['rights', 'support'],
    },
  ],
  workplace_school: [
    {
      id: 'work-1',
      en: 'Unwanted touching, pressure, or threats at work or school are never your fault. Ethiopia’s Labour Proclamation protects workers from sexual harassment and unfair dismissal, and you can document what happened safely in your Evidence Vault.',
      am: 'በስራ ቦታ ወይም በትምህርት ቤት የሚደርስ ያልተፈለገ ንክኪ፣ ጫና ወይም ማስፈራሪያ የእርስዎ ጥፋት አይደለም። የኢትዮጵያ የአሰሪና ሰራተኛ ህግ ሰራተኞችን ከወሲባዊ ትንኮሳ እና ከፍትሃዊ ያልሆነ ስንብት ይጠብቃል።',
      followUpEn:
        'Would you like to save a private record of what happened, or see your legal options?',
      followUpAm: 'የተፈጠረውን ነገር በሚስጥር መመዝገብ ወይም የህግ አማራጮችዎን ማየት ይፈልጋሉ?',
      questionKey: 'work_next',
      contentIds: ['path-legal-aid-01'],
      actions: ['rights', 'vault', 'support'],
    },
  ],
  physical: [
    {
      id: 'phys-1',
      en: 'I hear that you are dealing with physical harm or threats, and your safety comes first. You do not have to confront anyone or make a sudden move if that could put you at greater risk.',
      am: 'አካላዊ ጉዳት ወይም ማስፈራሪያ እየደረሰብዎት እንደሆነ ተረድቻለሁ፤ ደህንነትዎ ከሁሉም በፊት ይቀድማል። ለበለጠ አደጋ የሚያጋልጥ ከሆነ ማንንም መጋፈጥ ወይም ድንገተኛ እርምጃ መውሰድ አይጠበቅብዎትም።',
      followUpEn: 'Are you in a safe spot right now, and are there children with you?',
      followUpAm: 'አሁን ደህንነቱ በተጠበቀ ቦታ ላይ ነዎት? ልጆች ከእርስዎ ጋር አሉ?',
      questionKey: 'immediate_safety',
      contentIds: ['plan-step-safe-space-01', 'timebox-one-minute-01'],
      actions: ['safety_plan', 'support'],
    },
    {
      id: 'phys-2',
      en: 'When planning for safety, small quiet steps matter—like knowing a trusted neighbor, relative, or public place you could step away to if things escalate. If you have any injuries, confidential medical care is available at One-Stop Centers.',
      am: 'ለደህንነት ሲያስቡ ትናንሽ ጥንቃቄዎች ይረዳሉ—ለምሳሌ ሁኔታው ቢከፋ የሚሄዱበት የሚያምኑት ጎረቤት፣ ዘመድ ወይም የህዝብ ቦታ ማሰብ። ጉዳት ካለብዎት በOne-Stop ማዕከላት ሚስጥራዊ ህክምና ይገኛል።',
      followUpEn:
        'Is there a safe place you could go if you needed to step away, or someone checking your phone?',
      followUpAm: 'መውጣት ቢያስፈልግዎ የሚሄዱበት ደህና ቦታ አለ? ስልክዎን የሚፈትሽ ሰው አለ?',
      questionKey: 'safe_place',
      contentIds: ['plan-step-safe-space-01', 'path-health-first-01'],
      actions: ['safety_plan', 'care', 'support'],
    },
  ],
  sexual: [
    {
      id: 'sex-1',
      en: 'What happened to you is not your fault, and you deserve gentle, confidential care. At Ethiopian public hospital One-Stop Centers, you can get free medical care, HIV prevention (PEP), and counseling without reporting to police first.',
      am: 'የደረሰብዎት ነገር የእርስዎ ጥፋት አይደለም፤ ሚስጥራዊ እና አክባሪ እንክብካቤ ይገባዎታል። በኢትዮጵያ የመንግስት ሆስፒታል One-Stop ማዕከላት ፖሊስ ጋር ሳያመለክቱ ነጻ ህክምና፣ የኤችአይቪ መከላከያ (PEP) እና ምክር ማግኘት ይችላሉ።',
      followUpEn:
        'Did this happen within the last 72 hours, or longer ago? (Care is helpful either way.)',
      followUpAm: 'ይህ የተፈጠረው በቅርብ 72 ሰዓታት ውስጥ ነው ወይስ ከዚያ በፊት? (በሁለቱም ሁኔታ እርዳታ ይገኛል።)',
      questionKey: 'time_window_72h',
      contentIds: ['care-sv-window-01', 'glossary-pep-01', 'path-health-first-01'],
      actions: ['care', 'support'],
    },
    {
      id: 'sex-2',
      en: 'If it was recent, the 72-hour Care guide explains what happens at a clinic and optional steps before washing—and even after 72 hours, medical and emotional support are still available.',
      am: 'በቅርቡ ከሆነ የ72 ሰዓት የእንክብካቤ መመሪያው በክሊኒክ ውስጥ ምን እንደሚጠበቅ ያሳያል—ከ72 ሰዓት በኋላም ቢሆን የህክምና እና የስነ-ልቦና ድጋፍ ሁልጊዜ ይገኛል።',
      followUpEn:
        'Would you like to open the 72-hour Care guide or find the nearest One-Stop Center?',
      followUpAm: 'የ72 ሰዓት እንክብካቤ መመሪያውን መክፈት ወይም በአቅራቢያዎ ያለ One-Stop ማዕከል መፈለግ ይፈልጋሉ?',
      questionKey: 'care_next',
      contentIds: ['glossary-osc-01', 'script-clinic-01'],
      actions: ['care', 'support'],
    },
  ],
  economic: [
    {
      id: 'econ-1',
      en: 'Being cut off from money, your salary, or transport is a form of control, and it can make leaving or getting help feel impossible. You are not alone—public hospital One-Stop Centers and EWLA legal aid are free.',
      am: 'ከገንዘብ፣ ከደመወዝ ወይም ከትራንስፖርት መታገድ የቁጥጥር አይነት ሲሆን እርዳታ ማግኘትን አስቸጋሪ ሊያደርገው ይችላል። ብቻዎን አይደሉም—የመንግስት ሆስፒታል One-Stop ማዕከላት እና የEWLA የህግ እርዳታ ነጻ ናቸው።',
      followUpEn:
        'Would you like to see free support centers near you or read about your financial and property rights?',
      followUpAm: 'በአቅራቢያዎ ያሉ ነጻ የድጋፍ ማዕከላትን ማየት ወይም ስለ ንብረትና የገንዘብ መብቶችዎ ማንበብ ይፈልጋሉ?',
      questionKey: 'econ_next',
      contentIds: ['friction-cost-transport-01', 'path-legal-aid-01'],
      actions: ['support', 'rights'],
    },
  ],
  psychological: [
    {
      id: 'psych-1',
      en: 'Constant insults, threats, or isolation can wear down your confidence and make you feel trapped. Emotional abuse is real, even without physical bruises, and your feelings matter.',
      am: 'ተደጋጋሚ ስድብ፣ ማስፈራሪያ ወይም ከሰው መለየት በራስ መተማመንን ሊጎዳ እና እንደተዘጋብዎ እንዲሰማዎ ሊያደርግ ይችላል። አካላዊ ምልክት ባይኖርም ስሜታዊ ጥቃት እውነተኛ ነው።',
      followUpEn:
        'Do you have a trusted friend, relative, or counselor you feel safe talking with?',
      followUpAm: 'በሚስጥር ሊያናግሩት የሚችሉት የሚያምኑት ጓደኛ፣ ዘመድ ወይም አማካሪ አለ?',
      questionKey: 'trusted_person',
      contentIds: ['friction-privacy-02', 'script-friend-01'],
      actions: ['support', 'rights'],
    },
  ],
  tech_facilitated: [
    {
      id: 'tech-1',
      en: 'Having someone check your phone, track your location, or threaten you online is frightening. On a shared device, avoid sudden changes to passwords or deleting apps if that could provoke suspicion; you can press Esc anytime to return to the calendar.',
      am: 'ሰው ስልክዎን ሲፈትሽ፣ ቦታዎን ሲከታተል ወይም በኢንተርኔት ሲያስፈራራዎ በጣም አስጨናቂ ነው። በተጋራ ስልክ ላይ ጥርጣሬ እንዳይፈጠር ድንገተኛ ለውጥ ከማድረግ ይቆጠቡ፤ በማንኛውም ጊዜ Esc በመጫን ወደ ቀን መቁጠሪያው መመለስ ይችላሉ።',
      followUpEn:
        'Is someone sharing or checking this phone, or are you worried about photos or accounts?',
      followUpAm: 'ይህን ስልክ የሚፈትሽ ሰው አለ፣ ወይስ ስለ ፎቶዎች እና አካውንቶች ተጨንቀዋል?',
      questionKey: 'phone_risk',
      contentIds: ['tech-abuse-monitoring-01'],
      actions: ['more', 'vault', 'support'],
    },
  ],
  harmful_practice: [
    {
      id: 'harm-1',
      en: 'Being pressured into an early or forced marriage is against Ethiopian law, and you have the right to say no and ask for support. Confidential shelters and legal aid organizations can help you explore safe options.',
      am: 'ያለ እድሜ ወይም ያለ ፈቃድ ጋብቻ መገደድ በኢትዮጵያ ህግ የተከለከለ ነው፤ እምቢ የማለት እና ድጋፍ የመጠየቅ መብት አለዎት። ሚስጥራዊ መጠለያዎች እና የህግ እርዳታ ድርጅቶች ደህንነታቸው የተጠበቀ አማራጮችን እንዲያዩ ይረዱዎታል።',
      followUpEn:
        'Are you safe right now, and would you like to see organizations that support girls and women?',
      followUpAm: 'አሁን ደህና ነዎት? ልጃገረዶችን እና ሴቶችን የሚደግፉ ድርጅቶችን ማየት ይፈልጋሉ?',
      questionKey: 'immediate_safety',
      contentIds: ['rights-reporting-01', 'path-legal-aid-01'],
      actions: ['support', 'rights'],
    },
  ],
  unsure_if_abuse: [
    {
      id: 'unsure-1',
      en: 'It is very common to wonder whether what you are experiencing counts as abuse—especially when someone alternates between being kind and controlling or hurtful. You do not need a label to deserve support: if you feel unsafe, controlled, or afraid, your feelings are valid.',
      am: 'እየደረሰብዎት ያለው ነገር ጥቃት መሆኑን መጠራጠር የተለመደ ነው—በተለይ አንድ ሰው አንዴ ደግ አንዴ ደግሞ ተቆጣጣሪ ወይም ጎጂ ሲሆን። ድጋፍ ለማግኘት ስያሜ አያስፈልግም፤ ፍርሃት ወይም ጫና ከተሰማዎት ስሜትዎ ትክክል ነው።',
      followUpEn:
        'If you want, tell me a little about what has been happening so we can look at it together.',
      followUpAm: 'ከፈለጉ እየሆነ ስላለው ነገር በአጭሩ ይንገሩኝ እና አብረን እንየው።',
      questionKey: 'clarify_situation',
      contentIds: ['friction-privacy-02'],
      actions: ['rights', 'support'],
    },
  ],
  just_talk: [
    {
      id: 'talk-1',
      en: 'I am here to listen, with no rush and no pressure to do anything. You can share as much or as little as you want, or just take a quiet moment.',
      am: 'ያለ ምንም ችኮላ እና ጫና ለማዳመጥ እዚህ ነኝ። የፈለጉትን ያህል ማካፈል ወይም በዝግታ መነጋገር ይችላሉ።',
      followUpEn: 'What is weighing on your mind most today?',
      followUpAm: 'ዛሬ በጣም ያሳሰበዎት ነገር ምንድን ነው?',
      questionKey: 'open_listen',
      contentIds: [],
      actions: ['support'],
    },
  ],
  off_topic: [
    {
      id: 'off-topic-1',
      en: "This is outside my context. I can only help with women's safety, 72-hour health care, Ethiopian women's rights and laws, digital safety, or finding confidential support services.",
      am: 'ይህ ከአገልግሎቴ ውጭ ነው። እኔ ልረዳዎት የምችለው ስለ ሴቶች ደህንነት፣ የ72 ሰዓት የህክምና እንክብካቤ፣ የኢትዮጵያ የሴቶች መብትና ህግ፣ የስልክ ደህንነት፣ ወይም ሚስጥራዊ የድጋፍ አገልግሎቶች ብቻ ነው።',
      followUpEn: null,
      followUpAm: null,
      contentIds: [],
      actions: [],
      showOptionalTopics: false,
    },
  ],
  unknown: [
    {
      id: 'open-1',
      en: 'Thank you for reaching out. I am here to listen and help you at your own pace—whether you are dealing with something at home, at work, online, or just have a question about your rights or health.',
      am: 'ስለጻፉልኝ አመሰግናለሁ። በቤት፣ በስራ ቦታ፣ በኢንተርኔት ወይም ስለ መብትና ጤና ጥያቄ ካለዎት በራስዎ ፍጥነት ለመርዳት እዚህ ነኝ።',
      followUpEn:
        'Can you share a little more about what is going on for you right now? You can also tap a topic below if that is easier.',
      followUpAm: 'አሁን እየሆነ ስላለው ነገር ትንሽ ተጨማሪ ሊነግሩኝ ይችላሉ? ከፈለጉ ከታች ካሉት ርዕሶች አንዱን መምረጥ ይችላሉ።',
      questionKey: 'open_prompt',
      contentIds: [],
      actions: ['support', 'rights'],
      showOptionalTopics: true,
    },
    {
      id: 'open-2',
      en: 'Take your time—you do not have to explain everything perfectly. Whatever you are carrying, we can take it one small step at a time.',
      am: 'ጊዜ ይውሰዱ—ሁሉንም ነገር በዝርዝር ማስረዳት አያስፈልግም። ያለብዎትን ሁኔታ በትንሽ በትንሹ አብረን ማየት እንችላለን።',
      followUpEn:
        'Are you looking for information, someone to talk to, or help planning your next step?',
      followUpAm: 'መረጃ፣ የሚያናግሩት ሰው፣ ወይም ቀጣይ እርምጃዎን ማቀድ ይፈልጋሉ?',
      questionKey: 'desired_support',
      contentIds: [],
      actions: ['support', 'care', 'rights'],
      showOptionalTopics: true,
    },
  ],
};

function detectBucket(text: string, analysis: AnalyzeMessageResult): TopicBucket {
  const lower = text.toLowerCase();

  if (
    /\b(not sure if (this|it) is abuse|is this abuse|am i being abused)\b|ጥቃት ነው ወይ/.test(lower)
  ) {
    return 'unsure_if_abuse';
  }
  if (/\b(just want to talk|just listen|need someone to listen|talk only)\b|ማውራት ብቻ/.test(lower)) {
    return 'just_talk';
  }
  if (/\b(divorce|custody|alimony|child support)\b|ፍቺ|የልጆች/.test(lower)) {
    return 'divorce_custody';
  }
  if (
    /\b(workplace|boss|coworker|school|teacher|university|professor)\b|ስራ ቦታ|ትምህርት ቤት/.test(lower)
  ) {
    return 'workplace_school';
  }
  if (
    /\b(ethiopian law|law|legal|right|rights|constitution|proclamation)\b|የኢትዮጵያ ህግ|ህግ|መብት/.test(
      lower,
    )
  ) {
    return 'ethiopian_rights';
  }

  if (
    analysis.category === 'unknown' &&
    !/\b(help|scared|afraid|unsafe|hurt|pain|sad|cry|crying|alone|trapped|worried|stress|problem|trouble|issue|home|husband|partner|boyfriend|family|friend|sister|mother|shelter|clinic|hospital|doctor|nurse|pep|one-stop|police|ewla|report|vault|passport|hi|hello|hey|selam)\b|እርዳታ|ፈራሁ|ችግር|ሰላም|ደህና/.test(
      lower,
    )
  ) {
    return 'off_topic';
  }

  switch (analysis.category) {
    case 'physical':
      return 'physical';
    case 'sexual':
      return 'sexual';
    case 'economic':
      return 'economic';
    case 'psychological':
      return 'psychological';
    case 'tech_facilitated':
      return 'tech_facilitated';
    case 'harmful_practice':
      return 'harmful_practice';
    default:
      return 'unknown';
  }
}

export function buildOnDeviceRulesReply(
  text: string,
  analysis: AnalyzeMessageResult,
  summary: SituationSummary,
  language: Language,
): RulesReplyResult {
  const bucket = detectBucket(text, analysis);
  const candidates = VARIANTS[bucket];
  const unused = candidates.filter((v) => !summary.usedVariantIds.includes(v.id));
  const chosen = unused[0] ?? candidates[summary.usedVariantIds.length % candidates.length]!;
  const isAm = language === 'am';

  // Slot-filling: if we already asked this question key, pick a follow-up that hasn't been asked yet
  let followUp = isAm ? chosen.followUpAm : chosen.followUpEn;
  let questionKey = chosen.questionKey;

  if (questionKey && summary.askedQuestions.includes(questionKey)) {
    if (
      summary.immediateSafety === 'unknown' &&
      !summary.askedQuestions.includes('immediate_safety')
    ) {
      questionKey = 'immediate_safety';
      followUp = isAm ? 'አሁን ደህንነቱ በተጠበቀ ቦታ ላይ ነዎት?' : 'Are you in a safe place right now?';
    } else if (!summary.desiredSupport && !summary.askedQuestions.includes('desired_support')) {
      questionKey = 'desired_support';
      followUp = isAm
        ? 'ቀጥሎ ምን እንድናደርግ ይፈልጋሉ—መረጃ፣ ሪፖርት፣ ወይም ከባለሙያ ጋር መነጋገር?'
        : 'What would help most next—more information, starting a report, or connecting with a person?';
    } else {
      followUp = null;
    }
  }

  return {
    variantId: chosen.id,
    reply: isAm ? chosen.am : chosen.en,
    followUpQuestion: followUp,
    ...(questionKey ? { questionKey } : {}),
    contentIds: chosen.contentIds,
    actions: chosen.actions,
    showOptionalTopics: Boolean(chosen.showOptionalTopics),
  };
}
