export const staffUser = {
  email: 'staff.demo@synthetic.local',
  role: 'nurse',
  service: 'Adama Sample One-Stop Centre',
};

export const intakeRows = [
  {
    id: 'P-18K2',
    arrived: '09:40',
    status: 'waiting',
    scopes: 'triage_summary',
    note: 'SYNTHETIC — no personal data',
  },
  {
    id: 'P-29C4',
    arrived: '10:05',
    status: 'accepted',
    scopes: 'triage_summary, care_notes',
    note: 'SYNTHETIC — no personal data',
  },
  {
    id: 'P-31Q8',
    arrived: '11:12',
    status: 'referred',
    scopes: 'referral_routing',
    note: 'SYNTHETIC — no personal data',
  },
];

export const referralRows = [
  { id: 'R-01', from: 'Adama OSC', to: 'Addis Legal Desk', status: 'sent' },
  { id: 'R-02', from: 'Adama OSC', to: 'Mekelle Sample Stay', status: 'declined' },
];

export const capacity = [
  { desk: 'Nurse', load: 62 },
  { desk: 'Counsellor', load: 40 },
  { desk: 'Legal', load: 28 },
  { desk: 'Shelter beds', load: 90 },
];

export const gaps = [
  { region: 'Sample Zone', missing: 'Night counsellor', severity: 'high' },
  { region: 'Addis Ababa', missing: 'Verified shelter listing', severity: 'medium' },
];

export const audit = [
  { at: '08:14', actor: 'staff.demo', action: 'login', object: 'session' },
  { at: '09:41', actor: 'staff.demo', action: 'redeem', object: 'P-18K2' },
  { at: '10:07', actor: 'staff.demo', action: 'capacity_update', object: 'nurse_desk' },
];
