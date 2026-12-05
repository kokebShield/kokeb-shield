import type { Service, ServiceType, StaffProfile } from '@safe-path/shared';

export interface DemoOrganization {
  id: string;
  name: string;
  region: string;
  phone: string;
  type: ServiceType;
  verified: boolean;
}

export interface DemoAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'nurse' | 'counsellor';
  serviceId: string;
  specialty?: string;
  active: boolean;
}

export interface DemoConsultation {
  id: string;
  serviceId: string;
  topic: string;
  language: string;
  urgency: 'Urgent (<72h)' | 'Standard' | 'Follow-up';
  status: 'waiting' | 'in_session' | 'completed';
  notes: string;
  arrivedAt: string;
}

interface DemoStoreState {
  organizations: DemoOrganization[];
  accounts: DemoAccount[];
  consultations: DemoConsultation[];
}

const STORAGE_KEY = 'kokeb_demo_store_v1';

const INITIAL_STATE: DemoStoreState = {
  organizations: [
    {
      id: 'gandhi-osc',
      name: 'Gandhi Memorial Hospital One-Stop Center',
      region: 'Addis Ababa',
      phone: '+251 91 972 1145',
      type: 'one_stop_centre',
      verified: true,
    },
    {
      id: 'awsad-shelter',
      name: 'AWSAD Safe House & Shelter',
      region: 'Addis Ababa / Adama / Hawassa',
      phone: '+251 11 667 2290',
      type: 'shelter',
      verified: true,
    },
    {
      id: 'ewla-legal',
      name: 'EWLA Legal Aid Clinic (7711)',
      region: 'Nationwide',
      phone: '+251 11 550 8394',
      type: 'free_legal_aid',
      verified: true,
    },
  ],
  accounts: [
    {
      id: 'demo-admin-1',
      name: 'Kokeb System Admin',
      email: 'admin@kokeb.demo',
      password: 'Admin1234!',
      role: 'admin',
      serviceId: 'kokeb-admin',
      active: true,
    },
    {
      id: 'demo-org-1',
      name: 'Gandhi Memorial Coordinator',
      email: 'org@kokeb.demo',
      password: 'Org12345!',
      role: 'nurse',
      serviceId: 'gandhi-osc',
      active: true,
    },
    {
      id: 'demo-vol-1',
      name: 'Hanna T. (Volunteer Consultant)',
      email: 'volunteer@kokeb.demo',
      password: 'Vol12345!',
      role: 'counsellor',
      serviceId: 'gandhi-osc',
      specialty: 'Trauma Listening & 72h Care Guidance',
      active: true,
    },
  ],
  consultations: [
    {
      id: 'CONS-104',
      serviceId: 'gandhi-osc',
      topic: 'Within 72h medical care question & safe transit',
      language: 'Amharic',
      urgency: 'Urgent (<72h)',
      status: 'waiting',
      notes: 'Requested female nurse guidance before arriving at One-Stop room.',
      arrivedAt: 'Today · 10 mins ago',
    },
    {
      id: 'CONS-105',
      serviceId: 'gandhi-osc',
      topic: 'Safe temporary housing inquiry',
      language: 'Afaan Oromoo',
      urgency: 'Standard',
      status: 'in_session',
      notes: 'Checking open family bed with AWSAD partner liaison.',
      arrivedAt: 'Today · 42 mins ago',
    },
    {
      id: 'CONS-106',
      serviceId: 'ewla-legal',
      topic: 'Confidential legal rights options (no report yet)',
      language: 'English',
      urgency: 'Follow-up',
      status: 'waiting',
      notes: 'Prefers calm written checklist first.',
      arrivedAt: 'Today · 1 hr ago',
    },
  ],
};

function cloneInitial(): DemoStoreState {
  return JSON.parse(JSON.stringify(INITIAL_STATE)) as DemoStoreState;
}

function loadStore(): DemoStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneInitial();
    const parsed = JSON.parse(raw) as Partial<DemoStoreState>;
    return {
      organizations: parsed.organizations ?? cloneInitial().organizations,
      accounts: parsed.accounts ?? cloneInitial().accounts,
      consultations: parsed.consultations ?? cloneInitial().consultations,
    };
  } catch {
    return cloneInitial();
  }
}

function saveStore(state: DemoStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / SSR errors.
  }
}

export const DEMO_LOGIN_HINTS = [
  { role: 'Admin', email: 'admin@kokeb.demo', pass: 'Admin1234!' },
  { role: 'Organization', email: 'org@kokeb.demo', pass: 'Org12345!' },
  { role: 'Volunteer Consultant', email: 'volunteer@kokeb.demo', pass: 'Vol12345!' },
] as const;

export function authenticateDemoAccount(email: string, password: string): StaffProfile | null {
  const rawEmail = email.trim().toLowerCase();
  const cleanPass = password.trim();
  const aliasMap: Record<string, string> = {
    admin: 'admin@kokeb.demo',
    org: 'org@kokeb.demo',
    organization: 'org@kokeb.demo',
    volunteer: 'volunteer@kokeb.demo',
    consultant: 'volunteer@kokeb.demo',
  };
  const normalized = aliasMap[rawEmail] ?? rawEmail;
  const state = loadStore();
  // Always fall back to built-in seed accounts in case localStorage was stale or cleared partially
  const merged = [
    ...state.accounts,
    ...INITIAL_STATE.accounts.filter(
      (seed) => !state.accounts.some((existing) => existing.email.toLowerCase() === seed.email),
    ),
  ];
  const match = merged.find(
    (a) => a.active && a.email.toLowerCase() === normalized && a.password === cleanPass,
  );
  if (!match) return null;
  return {
    id: match.id,
    serviceId: match.serviceId,
    role: match.role,
    email: match.email,
    mfaVerified: true,
  };
}

export function listDemoOrganizations(): DemoOrganization[] {
  return loadStore().organizations;
}

export function listDemoConsultants(serviceId?: string): DemoAccount[] {
  const accounts = loadStore().accounts.filter((a) => a.role === 'counsellor');
  return serviceId ? accounts.filter((a) => a.serviceId === serviceId) : accounts;
}

export function listDemoAccounts(): DemoAccount[] {
  return loadStore().accounts;
}

export function createDemoOrganization(input: {
  id: string;
  name: string;
  region: string;
  phone: string;
  type: ServiceType;
  loginEmail: string;
  loginPassword: string;
}): { org: DemoOrganization; account: DemoAccount } {
  const state = loadStore();
  const org: DemoOrganization = {
    id: input.id.trim().toLowerCase(),
    name: input.name.trim(),
    region: input.region.trim(),
    phone: input.phone.trim(),
    type: input.type,
    verified: true,
  };
  const account: DemoAccount = {
    id: `demo-org-${Date.now()}`,
    name: `${org.name} Coordinator`,
    email: input.loginEmail.trim().toLowerCase(),
    password: input.loginPassword,
    role: 'nurse',
    serviceId: org.id,
    active: true,
  };
  state.organizations = [org, ...state.organizations.filter((o) => o.id !== org.id)];
  state.accounts = [account, ...state.accounts.filter((a) => a.email !== account.email)];
  saveStore(state);
  return { org, account };
}

export function createDemoConsultant(input: {
  name: string;
  email: string;
  password: string;
  serviceId: string;
  specialty: string;
}): DemoAccount {
  const state = loadStore();
  const account: DemoAccount = {
    id: `demo-vol-${Date.now()}`,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    role: 'counsellor',
    serviceId: input.serviceId,
    specialty: input.specialty.trim() || 'Survivor Support & Guidance',
    active: true,
  };
  state.accounts = [account, ...state.accounts.filter((a) => a.email !== account.email)];
  saveStore(state);
  return account;
}

export function toggleDemoAccountActive(id: string): DemoAccount[] {
  const state = loadStore();
  state.accounts = state.accounts.map((a) => (a.id === id ? { ...a, active: !a.active } : a));
  saveStore(state);
  return state.accounts;
}

export function listDemoConsultations(serviceId?: string): DemoConsultation[] {
  const items = loadStore().consultations;
  if (!serviceId) return items;
  const scoped = items.filter((c) => c.serviceId === serviceId);
  return scoped.length > 0 ? scoped : items;
}

export function updateDemoConsultation(
  id: string,
  patch: Partial<Pick<DemoConsultation, 'status' | 'notes'>>,
): DemoConsultation[] {
  const state = loadStore();
  state.consultations = state.consultations.map((c) => (c.id === id ? { ...c, ...patch } : c));
  saveStore(state);
  return state.consultations;
}

export function toServiceFallbackList(): Service[] {
  return loadStore().organizations.map((org) => ({
    id: org.id,
    type: org.type,
    names: { en: org.name, am: org.name, om: org.name, ti: org.name },
    region: org.region,
    zone: org.region,
    woreda: 'Woreda 01',
    landmark: 'Partner intake desk',
    phone_public: org.phone,
    hours: '24/7',
    languages: ['en', 'am', 'om', 'ti'],
    female_staff: true,
    accessibility: [],
    capacity_status: 'available',
    source: 'ORG_ADMIN',
    verified_by: org.verified ? 'kokeb-admin' : null,
    verified_at: org.verified ? new Date().toISOString() : null,
    synthetic: false,
    content_ids: [],
  }));
}
