import { randomBytes } from 'node:crypto';
import type { Language, Service, StaffRole } from '@safe-path/shared';
import { eq } from 'drizzle-orm';
import { generateSecret } from 'otplib';
import type { DbClient } from '../client.js';
import { services, staffUsers } from '../schema.js';
import { encryptAes256Gcm, hashSecretArgon2id } from '../../lib/crypto.js';

export function assertSafeSeedEnvironment(nodeEnv = process.env['NODE_ENV']): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run synthetic seed when NODE_ENV=production');
  }
}

export const SYNTHETIC_SERVICES_SEED: readonly Omit<Service, 'verified_by' | 'verified_at'>[] = [
  {
    id: 'svc-synth-001',
    type: 'one_stop_centre',
    names: {
      en: 'Synthetic Demo One-Stop Centre 01 (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region A',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 01',
    landmark: 'SYNTHETIC landmark 01',
    phone_public: 'SYNTHETIC-0001',
    hours: '24/7 (SYNTHETIC)',
    languages: ['en', 'am'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rightnow-placeholder-01', 'care-placeholder-01'],
  },
  {
    id: 'svc-synth-002',
    type: 'health_facility',
    names: {
      en: 'Synthetic Demo Health Centre A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region A',
    zone: 'Synthetic Zone 2',
    woreda: 'Synthetic Woreda 02',
    landmark: 'SYNTHETIC landmark 02',
    phone_public: 'SYNTHETIC-0002',
    hours: '24/7 (SYNTHETIC)',
    languages: ['en', 'am', 'om'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'svc-synth-003',
    type: 'health_facility',
    names: {
      en: 'Synthetic Demo Clinic B (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region B',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 03',
    landmark: 'SYNTHETIC landmark 03',
    phone_public: 'SYNTHETIC-0003',
    hours: '08:00-20:00 (SYNTHETIC)',
    languages: ['en', 'om'] satisfies Language[],
    female_staff: true,
    accessibility: [],
    capacity_status: 'limited',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-02'],
  },
  {
    id: 'svc-synth-004',
    type: 'shelter',
    names: {
      en: 'Synthetic Demo Safe House A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region A',
    zone: 'Synthetic Zone 3',
    woreda: 'Synthetic Woreda 04',
    landmark: 'SYNTHETIC landmark 04',
    phone_public: 'SYNTHETIC-0004',
    hours: '24/7 intake by referral (SYNTHETIC)',
    languages: ['en', 'am'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'limited',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rightnow-placeholder-02'],
  },
  {
    id: 'svc-synth-005',
    type: 'shelter',
    names: {
      en: 'Synthetic Demo Safe House B (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region C',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 05',
    landmark: 'SYNTHETIC landmark 05',
    phone_public: 'SYNTHETIC-0005',
    hours: '08:00-18:00 (SYNTHETIC)',
    languages: ['en', 'ti'] satisfies Language[],
    female_staff: true,
    accessibility: [],
    capacity_status: 'full',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rightnow-placeholder-02'],
  },
  {
    id: 'svc-synth-006',
    type: 'specialised_police_unit',
    names: {
      en: 'Synthetic Demo Protection Desk A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region B',
    zone: 'Synthetic Zone 2',
    woreda: 'Synthetic Woreda 06',
    landmark: 'SYNTHETIC landmark 06',
    phone_public: 'SYNTHETIC-0006',
    hours: '24/7 (SYNTHETIC)',
    languages: ['en', 'am', 'om'] satisfies Language[],
    female_staff: true,
    accessibility: [],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rights-placeholder-01'],
  },
  {
    id: 'svc-synth-007',
    type: 'free_legal_aid',
    names: {
      en: 'Synthetic Demo Legal Aid Clinic A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region A',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 07',
    landmark: 'SYNTHETIC landmark 07',
    phone_public: 'SYNTHETIC-0007',
    hours: 'Mon-Fri 08:30-17:00 (SYNTHETIC)',
    languages: ['en', 'am'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rights-placeholder-02'],
  },
  {
    id: 'svc-synth-008',
    type: 'free_legal_aid',
    names: {
      en: 'Synthetic Demo Legal Aid Desk B (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region D',
    zone: 'Synthetic Zone 2',
    woreda: 'Synthetic Woreda 08',
    landmark: 'SYNTHETIC landmark 08',
    phone_public: 'SYNTHETIC-0008',
    hours: 'Mon-Fri 09:00-16:30 (SYNTHETIC)',
    languages: ['en', 'om'] satisfies Language[],
    female_staff: false,
    accessibility: [],
    capacity_status: 'limited',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rights-placeholder-02'],
  },
  {
    id: 'svc-synth-009',
    type: 'psychosocial',
    names: {
      en: 'Synthetic Demo Counselling Unit A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region C',
    zone: 'Synthetic Zone 2',
    woreda: 'Synthetic Woreda 09',
    landmark: 'SYNTHETIC landmark 09',
    phone_public: 'SYNTHETIC-0009',
    hours: '08:00-17:30 (SYNTHETIC)',
    languages: ['en', 'ti', 'am'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['plan-placeholder-01'],
  },
  {
    id: 'svc-synth-010',
    type: 'hotline',
    names: {
      en: 'Synthetic Demo Info Line A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region A',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 10',
    landmark: 'SYNTHETIC landmark 10',
    phone_public: 'SYNTHETIC-0010',
    hours: '24/7 (SYNTHETIC)',
    languages: ['en', 'am', 'om', 'ti'] satisfies Language[],
    female_staff: true,
    accessibility: [],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['rightnow-placeholder-01'],
  },
  {
    id: 'svc-synth-011',
    type: 'livelihood',
    names: {
      en: 'Synthetic Demo Livelihood Hub A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region D',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 11',
    landmark: 'SYNTHETIC landmark 11',
    phone_public: 'SYNTHETIC-0011',
    hours: 'Mon-Fri 09:00-17:00 (SYNTHETIC)',
    languages: ['en', 'om'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'paused',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['plan-placeholder-02'],
  },
  {
    id: 'svc-synth-012',
    type: 'one_stop_centre',
    names: {
      en: 'Synthetic Demo One-Stop Centre 02 (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region B',
    zone: 'Synthetic Zone 3',
    woreda: 'Synthetic Woreda 12',
    landmark: 'SYNTHETIC landmark 12',
    phone_public: 'SYNTHETIC-0012',
    hours: '24/7 (SYNTHETIC)',
    languages: ['en', 'am', 'om'] satisfies Language[],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01', 'rights-placeholder-01'],
  },
];

interface SeedStaffSpec {
  email: string;
  role: StaffRole;
  serviceId: string;
}

const SYNTHETIC_STAFF_SPECS: readonly SeedStaffSpec[] = [
  { email: 'admin@synthetic.local', role: 'admin', serviceId: 'svc-synth-001' },
  { email: 'nurse@synthetic.local', role: 'nurse', serviceId: 'svc-synth-002' },
  { email: 'shelter@synthetic.local', role: 'shelter_coordinator', serviceId: 'svc-synth-004' },
  { email: 'legal@synthetic.local', role: 'legal_officer', serviceId: 'svc-synth-007' },
  { email: 'counsellor@synthetic.local', role: 'counsellor', serviceId: 'svc-synth-009' },
  { email: 'responder@synthetic.local', role: 'responder', serviceId: 'svc-synth-010' },
];

export interface SeededStaffCredential {
  email: string;
  role: StaffRole;
  serviceId: string;
  password: string;
  totpSecret: string;
}

export interface SeedResult {
  servicesCount: number;
  createdStaff: SeededStaffCredential[];
}

export async function seedDatabase(db: DbClient, appEncryptionKey: string): Promise<SeedResult> {
  assertSafeSeedEnvironment();
  for (const svc of SYNTHETIC_SERVICES_SEED) {
    await db
      .insert(services)
      .values({
        ...svc,
        verified_by: null,
        verified_at: null,
      })
      .onConflictDoNothing({ target: services.id });
  }

  const createdStaff: SeededStaffCredential[] = [];

  for (const spec of SYNTHETIC_STAFF_SPECS) {
    const existing = await db
      .select({ id: staffUsers.id })
      .from(staffUsers)
      .where(eq(staffUsers.email, spec.email))
      .limit(1);

    if (existing.length > 0) {
      continue;
    }

    const password = randomBytes(12).toString('base64url');
    const passwordHash = await hashSecretArgon2id(password);
    const totpSecret = generateSecret();
    const totpSecretEnc = encryptAes256Gcm(totpSecret, appEncryptionKey);

    await db
      .insert(staffUsers)
      .values({
        email: spec.email,
        role: spec.role,
        service_id: spec.serviceId,
        password_hash: passwordHash,
        totp_secret_enc: totpSecretEnc,
      })
      .onConflictDoNothing({ target: staffUsers.email });

    createdStaff.push({
      email: spec.email,
      role: spec.role,
      serviceId: spec.serviceId,
      password,
      totpSecret,
    });
  }

  return {
    servicesCount: SYNTHETIC_SERVICES_SEED.length,
    createdStaff,
  };
}

export const PARTNER_ORG_SERVICES_SEED: readonly Omit<Service, 'verified_by' | 'verified_at'>[] = [
  {
    id: 'gandhi-osc',
    type: 'one_stop_centre',
    names: {
      en: 'Gandhi Memorial Hospital One-Stop Center (SYNTHETIC DEMO)',
      am: 'ጋንዲ መታሰቢያ ሆስፒታል የአንድ መስኮት ማዕከል',
      om: 'Giddugala Tajaajila Tokko Hospitaala Gaandii',
      ti: 'ሆስፒታል ጋንዲ ማእከል ሓደ መስኮት',
    },
    region: 'Addis Ababa',
    zone: 'Kirkos',
    woreda: 'Addis Ababa Central',
    landmark: 'Gandhi Memorial Hospital Campus (DEMO)',
    phone_public: 'SYNTHETIC-GANDHI',
    hours: '24/7 confidential medical care (72h PEP), counseling & legal desk',
    languages: ['en', 'am', 'om'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01', 'rightnow-placeholder-01'],
  },
  {
    id: 'menelik-osc',
    type: 'one_stop_centre',
    names: {
      en: 'Menelik II Referral Hospital One-Stop Center (SYNTHETIC DEMO)',
      am: 'ዳግማዊ ምኒልክ ሪፈራል ሆስፒታል የአንድ መስኮት ማዕከል',
      om: 'Giddugala Hospitaala Miiniilik II',
      ti: 'ሆስፒታል ዳግማይ ምኒልክ ማእከል ሓደ መስኮት',
    },
    region: 'Addis Ababa',
    zone: 'Yeka',
    woreda: 'Yeka Sub-City',
    landmark: 'Menelik II Hospital Grounds (DEMO)',
    phone_public: 'SYNTHETIC-MENELIK',
    hours: '24/7 medical treatment, counseling & legal linkage',
    languages: ['en', 'am', 'om'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'tirunesh-beijing-osc',
    type: 'one_stop_centre',
    names: {
      en: 'Tirunesh Beijing Hospital One-Stop Center (SYNTHETIC DEMO)',
      am: 'ጥሩነሽ ቤጂንግ ሆስፒታል የአንድ መስኮት ማዕከል',
      om: 'Giddugala Hospitaala Xirunash Beejing',
      ti: 'ሆስፒታል ጥሩነሽ ቤጂንግ ማእከል ሓደ መስኮት',
    },
    region: 'Addis Ababa',
    zone: 'Akaki Kality',
    woreda: 'Akaki Kality',
    landmark: 'Tirunesh Beijing Campus (DEMO)',
    phone_public: 'SYNTHETIC-TIRUNESH',
    hours: '24/7 hospital care & counseling',
    languages: ['en', 'am', 'om'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'adama-osc',
    type: 'one_stop_centre',
    names: {
      en: 'Adama Hospital Medical College One-Stop Center (SYNTHETIC DEMO)',
      am: 'አዳማ ሆስፒታል ሜዲካል ኮሌጅ የአንድ መስኮት ማዕከል',
      om: 'Giddugala Tajaajila Tokko Hospitaala Adaamaa',
      ti: 'ሆስፒታል ኣዳማ ማእከል ሓደ መስኮት',
    },
    region: 'Oromia',
    zone: 'Adama',
    woreda: 'Adama City',
    landmark: 'Adama Hospital Medical College (DEMO)',
    phone_public: 'SYNTHETIC-ADAMA',
    hours: '24/7 medical care, counseling & legal support',
    languages: ['om', 'am', 'en'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'hawassa-osc',
    type: 'one_stop_centre',
    names: {
      en: 'Hawassa University Hospital One-Stop Center (SYNTHETIC DEMO)',
      am: 'ሀዋሳ ዩኒቨርሲቲ ሆስፒታል የአንድ መስኮት ማዕከል',
      om: 'Giddugala Hospitaala Yuunivarsiitii Hawaasaa',
      ti: 'ሆስፒታል ዩኒቨርሲቲ ሃዋሳ ማእከል ሓደ መስኮት',
    },
    region: 'Sidama',
    zone: 'Hawassa',
    woreda: 'Hawassa City',
    landmark: 'Hawassa Referral Hospital (DEMO)',
    phone_public: 'SYNTHETIC-HAWASSA',
    hours: '24/7 emergency medical care & referrals',
    languages: ['am', 'en'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'bahirdar-osc',
    type: 'one_stop_centre',
    names: {
      en: 'Felege Hiwot & Tibebe Ghion One-Stop Center (SYNTHETIC DEMO)',
      am: 'ፈለገ ሕይወት እና ጥበበ ግዮን የአንድ መስኮት ማዕከል',
      om: 'Giddugala Baahir Daar',
      ti: 'ማእከል ሓደ መስኮት ባህር ዳር',
    },
    region: 'Amhara',
    zone: 'Bahir Dar',
    woreda: 'Bahir Dar City',
    landmark: 'Hospital One-Stop Unit (DEMO)',
    phone_public: 'SYNTHETIC-BAHIRDAR',
    hours: '24/7 trauma care, medical exam & psychosocial support',
    languages: ['am', 'en'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'awsad-shelter',
    type: 'shelter',
    names: {
      en: "AWSAD (Association for Women's Sanctuary & Development) (SYNTHETIC DEMO)",
      am: 'አውሳድ (የሴቶች መጠለያና ልማት ማኅበር)',
      om: 'AWSAD Mana Eegumsaa Dubartootaa',
      ti: 'ኣውሳድ (መዕቆቢ ኣንስቲ)',
    },
    region: 'Nationwide',
    zone: 'Addis Ababa & Regional Branches',
    woreda: 'Intake by safe referral',
    landmark: 'Confidential Shelter Network (DEMO)',
    phone_public: 'SYNTHETIC-AWSAD',
    hours: '24/7 safe house intake, trauma healing, legal & medical help',
    languages: ['en', 'am', 'om', 'ti'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'limited',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['rightnow-placeholder-02'],
  },
  {
    id: 'oprifs-girls',
    type: 'shelter',
    names: {
      en: 'OPRIFS (Safe Homes & Girls Protection) (SYNTHETIC DEMO)',
      am: 'ኦፕሪፍስ (የልጃገረዶች እና ሴቶች ጥበቃ እና መጠለያ)',
      om: 'OPRIFS Eegumsa Shamarranii',
      ti: 'ኦፕሪፍስ (ሓለዋ ደቂ ኣንስትዮ)',
    },
    region: 'Addis Ababa',
    zone: 'Addis Ababa',
    woreda: 'Safe Home Network',
    landmark: 'Safe House Desk (DEMO)',
    phone_public: 'SYNTHETIC-OPRIFS',
    hours: 'Safe homes, counseling & reintegration',
    languages: ['en', 'am', 'om'],
    female_staff: true,
    accessibility: [],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['rightnow-placeholder-02'],
  },
  {
    id: 'ewla-legal',
    type: 'free_legal_aid',
    names: {
      en: 'EWLA Legal Aid Offices (SYNTHETIC DEMO)',
      am: 'የኢትዮጵያ የሴቶች ሕግ ባለሙያዎች ማኅበር ቢሮዎች',
      om: 'Waajjira Gargaarsa Seeraa EWLA',
      ti: 'ቤት ጽሕፈት ሕጋዊ ሓገዝ EWLA',
    },
    region: 'Nationwide',
    zone: 'Addis Ababa & Regional Chapters',
    woreda: 'Legal Aid Desk',
    landmark: 'EWLA Center (DEMO)',
    phone_public: 'SYNTHETIC-EWLA',
    hours: 'Mon-Fri free legal representation & court accompaniment',
    languages: ['en', 'am', 'om', 'ti'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['rights-placeholder-01'],
  },
  {
    id: 'ewla-7711',
    type: 'hotline',
    names: {
      en: 'EWLA National Helpline Desk (SYNTHETIC DEMO)',
      am: 'የኢትዮጵያ የሴቶች ሕግ ባለሙያዎች ማኅበር የእርዳታ መስመር',
      om: 'Toora Bilbilaa Bilisaa EWLA',
      ti: 'ነጻ መስመር ሓገዝ EWLA',
    },
    region: 'Nationwide',
    zone: 'National Desk',
    woreda: 'Remote Intake',
    landmark: 'Toll-Free Dispatch Desk (DEMO)',
    phone_public: 'SYNTHETIC-7711',
    hours: 'Free legal advice, crisis counseling & referrals',
    languages: ['en', 'am', 'om', 'ti'],
    female_staff: true,
    accessibility: [],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['rights-placeholder-01'],
  },
  {
    id: 'fgae-youth',
    type: 'health_facility',
    names: {
      en: 'FGAE Confidential Health & Youth Clinics (SYNTHETIC DEMO)',
      am: 'የኢትዮጵያ ቤተሰብ መምሪያ ማኅበር (FGAE)',
      om: 'Kiliniika Fayyaa FGAE',
      ti: 'ክሊኒክ ጥዕና FGAE',
    },
    region: 'Nationwide',
    zone: 'Addis Ababa & Regional Clinics',
    woreda: 'Clinic Network',
    landmark: 'Youth Clinic Desk (DEMO)',
    phone_public: 'SYNTHETIC-FGAE',
    hours: 'Confidential women & youth health clinics',
    languages: ['en', 'am', 'om', 'ti'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'setaweet',
    type: 'psychosocial',
    names: {
      en: 'Setaweet Movement Psychosocial Desk (SYNTHETIC DEMO)',
      am: 'ሴታዊት ንቅናቄ',
      om: 'Sochii Setaweet',
      ti: 'ምንቅስቓስ ሰታዊት',
    },
    region: 'Addis Ababa',
    zone: 'Addis Ababa',
    woreda: 'Counseling Center',
    landmark: 'Psychosocial Hub (DEMO)',
    phone_public: 'SYNTHETIC-SETAWEET',
    hours: 'Psychosocial support circles & advocacy',
    languages: ['am', 'en'],
    female_staff: true,
    accessibility: [],
    capacity_status: 'available',
    source: 'PARTNER_DEMO_SEED',
    synthetic: true,
    content_ids: ['care-placeholder-02'],
  },
];

const PARTNER_STAFF_SPECS: readonly SeedStaffSpec[] = [
  { email: 'gandhi@synthetic.local', role: 'nurse', serviceId: 'gandhi-osc' },
  { email: 'menelik@synthetic.local', role: 'nurse', serviceId: 'menelik-osc' },
  { email: 'adama@synthetic.local', role: 'nurse', serviceId: 'adama-osc' },
  { email: 'awsad@synthetic.local', role: 'shelter_coordinator', serviceId: 'awsad-shelter' },
  { email: 'oprifs@synthetic.local', role: 'shelter_coordinator', serviceId: 'oprifs-girls' },
  { email: 'ewla@synthetic.local', role: 'legal_officer', serviceId: 'ewla-legal' },
  { email: 'setaweet@synthetic.local', role: 'counsellor', serviceId: 'setaweet' },
];

export async function seedPartnerOrganizations(
  db: DbClient,
  appEncryptionKey: string,
): Promise<SeedResult> {
  assertSafeSeedEnvironment();
  for (const svc of PARTNER_ORG_SERVICES_SEED) {
    await db
      .insert(services)
      .values({
        ...svc,
        verified_by: null,
        verified_at: null,
      })
      .onConflictDoNothing({ target: services.id });
  }

  const createdStaff: SeededStaffCredential[] = [];

  for (const spec of PARTNER_STAFF_SPECS) {
    const existing = await db
      .select({ id: staffUsers.id })
      .from(staffUsers)
      .where(eq(staffUsers.email, spec.email))
      .limit(1);

    if (existing.length > 0) {
      continue;
    }

    const password = randomBytes(12).toString('base64url');
    const passwordHash = await hashSecretArgon2id(password);
    const totpSecret = generateSecret();
    const totpSecretEnc = encryptAes256Gcm(totpSecret, appEncryptionKey);

    await db
      .insert(staffUsers)
      .values({
        email: spec.email,
        role: spec.role,
        service_id: spec.serviceId,
        password_hash: passwordHash,
        totp_secret_enc: totpSecretEnc,
      })
      .onConflictDoNothing({ target: staffUsers.email });

    createdStaff.push({
      email: spec.email,
      role: spec.role,
      serviceId: spec.serviceId,
      password,
      totpSecret,
    });
  }

  return {
    servicesCount: PARTNER_ORG_SERVICES_SEED.length,
    createdStaff,
  };
}

export { seedLicensingAndOrganizations } from './licensing.js';
