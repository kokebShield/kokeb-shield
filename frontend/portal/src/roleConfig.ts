import type { CapacityStatus, ServiceType, StaffRole } from '@safe-path/shared';

export interface RoleDeskTheme {
  accentHex: string;
  tintBgHex: string;
  tintBorderHex: string;
}

export interface RoleDeskConfig {
  role: StaffRole;
  portalTitle: string;
  roleLabel: string;
  defaultRoute: string;
  theme: RoleDeskTheme;
  navLabels: {
    intake: string;
    consultantDesk?: string;
    consultants?: string;
    referrals: string;
    capacity: string;
    gaps: string;
    alerts: string;
    audit: string;
    admin: string;
    reportCodes?: string;
    organizations?: string;
    plans?: string;
    paymentsAdmin?: string;
    license?: string;
    roadmap?: string;
  };
  intake: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    protocolTitle: string;
    checklist: readonly string[];
    highlightScopes: readonly string[];
    redeemButton: string;
    emptyQueue: string;
    quickReplies: readonly string[];
  };
  referrals: {
    heading: string;
    subtitle: string;
    recommendedTypes: readonly ServiceType[];
    recommendedHeading: string;
  };
  capacity: {
    heading: string;
    subtitle: string;
    options: Record<CapacityStatus, { label: string; hint: string }>;
  };
}

export const ROLE_DESK_CONFIG: Record<StaffRole, RoleDeskConfig> = {
  nurse: {
    role: 'nurse',
    portalTitle: 'One-Stop Clinical Desk',
    roleLabel: 'Clinical Triage Nurse',
    defaultRoute: '/intake',
    theme: {
      accentHex: '#1b4332',
      tintBgHex: '#dfeae2',
      tintBorderHex: '#c2d6c8',
    },
    navLabels: {
      intake: 'Clinical Triage',
      consultants: 'Volunteer Consultants',
      referrals: 'Shelter & Legal Handoffs',
      capacity: 'Ward & PEP Availability',
      gaps: 'Gaps',
      alerts: 'Alerts',
      audit: 'Audit',
      admin: 'Admin',
    },
    intake: {
      eyebrow: 'Clinical Triage',
      heading: 'Clinical intake & 72h PEP queue',
      subtitle:
        'Redeem survivor codes in private, prioritize within-72h medical/PEP windows, decrypt only consented clinical scopes, and hand off warmly to shelter or legal aid.',
      protocolTitle: 'Clinical & 72h Emergency Checklist',
      checklist: [
        'Prioritize passports flagged Within 72h medical window for HIV PEP and emergency contraception.',
        'Record clinical/forensic consent notes locally in your EHR — never upload clinical text to server logs.',
        'Coordinate emergency safe shelter transfer via Referrals before discharge if returning home is unsafe.',
      ],
      highlightScopes: ['medical', 'triage_summary'],
      redeemButton: 'Redeem clinical passport',
      emptyQueue: 'No clinical passports waiting in queue.',
      quickReplies: [
        'Clinical triage nurse on duty now — come directly to the One-Stop room for confidential 72h care.',
        'Female clinician available. Tell us if you also need a warm handoff to safe shelter or EWLA legal aid.',
      ],
    },
    referrals: {
      heading: 'Post-clinical warm handoffs',
      subtitle:
        'Route survivors from One-Stop clinical care to verified safe shelters, legal protection, or trauma counselling without exposing clinical notes.',
      recommendedTypes: ['shelter', 'free_legal_aid', 'psychosocial', 'one_stop_centre'],
      recommendedHeading: 'Priority post-medical partners',
    },
    capacity: {
      heading: 'Clinical & 24h PEP ward availability',
      subtitle: 'Updates appear immediately in the Survivor Directory and Helper clinical routing.',
      options: {
        available: {
          label: 'Accepting 24/7 clinical & PEP walk-ins',
          hint: 'One-Stop exam room, PEP starter packs, and female clinician available.',
        },
        limited: {
          label: 'Urgent / within-72h triage priority',
          hint: 'Non-urgent follow-ups may wait; urgent clinical cases accepted immediately.',
        },
        full: {
          label: 'Ward at full capacity',
          hint: 'Direct survivors to neighboring One-Stop Centre while coordinating overflow.',
        },
        paused: {
          label: 'Clinic intake temporarily paused',
          hint: 'Hidden from immediate walk-in suggestions until reopened.',
        },
      },
    },
  },

  shelter_coordinator: {
    role: 'shelter_coordinator',
    portalTitle: 'Safe Shelter Desk',
    roleLabel: 'Safe House Coordinator',
    defaultRoute: '/intake',
    theme: {
      accentHex: '#8a5a12',
      tintBgHex: '#fbf4e8',
      tintBorderHex: '#e4cca3',
    },
    navLabels: {
      intake: 'Bed & Intake Requests',
      consultants: 'Volunteer Consultants',
      referrals: 'Partner Transfers',
      capacity: 'Bed & Room Count',
      gaps: 'Gaps',
      alerts: 'Alerts',
      audit: 'Audit',
      admin: 'Admin',
    },
    intake: {
      eyebrow: 'Safe Housing',
      heading: 'Safe-house placement & bed queue',
      subtitle:
        'Coordinate confidential emergency stays, check dependent/child space needs via encrypted reply, and keep shelter street locations off the wire.',
      protocolTitle: 'Safe Shelter Intake & OPSEC Checklist',
      checklist: [
        'Never share exact shelter street address until an encrypted pickup plan and identity check are confirmed.',
        'Confirm bed fit, accompanying children, medical urgency (<72h PEP first), and transit safety.',
        'Arrange accompanied medical or legal referrals through Partner Transfers once settled.',
      ],
      highlightScopes: ['safety_plan', 'triage_summary'],
      redeemButton: 'Redeem shelter request',
      emptyQueue: 'No emergency shelter requests waiting.',
      quickReplies: [
        'Emergency safe bed is held for you. Reply when ready so we can share a safe public pickup point.',
        'Please let us know if you have children accompanying you or need medical escort to a One-Stop clinic first.',
      ],
    },
    referrals: {
      heading: 'Medical, legal & stabilization transfers',
      subtitle:
        'Connect shelter residents to One-Stop medical care, free legal protection, or livelihood programs.',
      recommendedTypes: ['one_stop_centre', 'free_legal_aid', 'psychosocial', 'livelihood'],
      recommendedHeading: 'Priority resident support partners',
    },
    capacity: {
      heading: 'Safe-house beds & family room status',
      subtitle:
        'Keep bed status accurate so survivors and referring nurses never travel to a full safe house.',
      options: {
        available: {
          label: 'Beds open for immediate stay',
          hint: 'Adult and family safe beds ready for confidential placement tonight.',
        },
        limited: {
          label: 'Last 1–2 emergency spots remaining',
          hint: 'Coordinate intake timing before dispatch; dependents may require check.',
        },
        full: {
          label: 'Safe house at full occupancy',
          hint: 'No overnight beds free right now — route urgent stays to alternate shelter.',
        },
        paused: {
          label: 'Relocation / security pause',
          hint: 'Intake paused for facility maintenance or security protocol.',
        },
      },
    },
  },

  legal_officer: {
    role: 'legal_officer',
    portalTitle: 'Legal Aid & Protection Desk',
    roleLabel: 'Legal Aid Officer',
    defaultRoute: '/intake',
    theme: {
      accentHex: '#1e4d6b',
      tintBgHex: '#edf3f8',
      tintBorderHex: '#bed2e0',
    },
    navLabels: {
      intake: 'Case & Evidence Intake',
      consultants: 'Volunteer Consultants',
      referrals: 'Court & OSC Referrals',
      capacity: 'Advocate Docket Load',
      gaps: 'Gaps',
      alerts: 'Alerts',
      audit: 'Audit',
      admin: 'Admin',
    },
    intake: {
      eyebrow: 'Legal Protection',
      heading: 'Legal aid & evidence intake docket',
      subtitle:
        'Review survivor-consented legal needs, coordinate protection orders and Family Law support, and preserve evidence hashes without centralizing PII.',
      protocolTitle: 'Legal Representation & Evidence Checklist',
      checklist: [
        'Verify whether urgent medical/forensic exam (<72h) has been completed at a One-Stop Centre first.',
        'Only request evidence receipts or documents the survivor explicitly consents to bring for court/police filing.',
        'Track protection order urgency and coordinate shelter safety if abuser lives in the household.',
      ],
      highlightScopes: ['legal_needs', 'evidence_ref'],
      redeemButton: 'Redeem legal case code',
      emptyQueue: 'No legal aid case codes waiting in docket.',
      quickReplies: [
        'A legal aid advocate has picked up your code. Let us know if you seek an emergency protection order or legal advice.',
        'Keep your SHA-256 timestamp receipt safe on your device; bring it only when you decide to file.',
      ],
    },
    referrals: {
      heading: 'Coordinated protection & forensic handoffs',
      subtitle:
        'Refer clients safely to safe houses, One-Stop forensic medical units, or specialized police family desks.',
      recommendedTypes: ['shelter', 'one_stop_centre', 'specialised_police_unit', 'psychosocial'],
      recommendedHeading: 'Priority legal & safety partners',
    },
    capacity: {
      heading: 'Advocate & legal clinic docket load',
      subtitle:
        'Reflects lawyer availability for pro-bono protection filings, court representation, and walk-in consultations.',
      options: {
        available: {
          label: 'Accepting new legal aid briefs',
          hint: 'Legal officers available for consultations, protection orders, and representation.',
        },
        limited: {
          label: 'Emergency protection orders only',
          hint: 'High court docket load — immediate safety filings prioritized today.',
        },
        full: {
          label: 'Advocate docket full',
          hint: 'New briefs routed to partner clinics or 7711 hotline legal triage.',
        },
        paused: {
          label: 'Legal walk-in clinic closed',
          hint: 'Court recess or outreach closure; resume updates via hotline.',
        },
      },
    },
  },

  counsellor: {
    role: 'counsellor',
    portalTitle: 'Volunteer Consultant Desk',
    roleLabel: 'Volunteer Consultant',
    defaultRoute: '/consultant',
    theme: {
      accentHex: '#3f6132',
      tintBgHex: '#eef5eb',
      tintBorderHex: '#c5d8bc',
    },
    navLabels: {
      intake: 'Support Requests',
      consultantDesk: 'Consultant Desk',
      referrals: 'Care Continuity',
      capacity: 'My Availability',
      gaps: 'Gaps',
      alerts: 'Alerts',
      audit: 'Audit',
      admin: 'Admin',
    },
    intake: {
      eyebrow: 'Psychosocial Care',
      heading: 'Trauma support & follow-up requests',
      subtitle:
        'Listen without judgment, respect survivor pacing, offer grounding & support circles, and link softly to medical or legal aid only when requested.',
      protocolTitle: 'Psychological First Aid (PFA) Guidelines',
      checklist: [
        'Open gently — never press for graphic incident details beyond what the survivor chose to share.',
        'Confirm safe communication times and language preference (Amharic, Afaan Oromo, Tigrigna, English).',
        'Ask permission before initiating warm referrals to One-Stop medical care or safe housing.',
      ],
      highlightScopes: ['triage_summary', 'safety_plan'],
      redeemButton: 'Open support request',
      emptyQueue: 'No counselling support requests waiting.',
      quickReplies: [
        'We are here at your pace — no pressure to share more than feels safe. Would you like a quiet session or call?',
        'A female counsellor can meet confidentially or help connect you with shelter/legal support whenever you choose.',
      ],
    },
    referrals: {
      heading: 'Holistic care continuity referrals',
      subtitle:
        'Send survivor-consented warm links to medical care, safe housing, legal aid, or economic empowerment.',
      recommendedTypes: ['one_stop_centre', 'shelter', 'free_legal_aid', 'livelihood'],
      recommendedHeading: 'Holistic wrap-around partners',
    },
    capacity: {
      heading: 'Counsellor & support circle capacity',
      subtitle:
        'Shows whether trauma counsellors and peer support circles have open confidential slots today.',
      options: {
        available: {
          label: 'Counselling sessions open today',
          hint: 'Individual trauma counselling and peer support scheduling available.',
        },
        limited: {
          label: 'Crisis check-ins only today',
          hint: 'Full therapy calendar; same-day crisis PFA calls prioritized.',
        },
        full: {
          label: 'Caseload full — waitlist active',
          hint: 'Direct immediate distress callers to Setaweet/7711 helplines or partner units.',
        },
        paused: {
          label: 'Counselling desk offline',
          hint: 'Temporary outreach/off-hours pause.',
        },
      },
    },
  },

  responder: {
    role: 'responder',
    portalTitle: 'Emergency Responder Desk',
    roleLabel: 'Emergency Coordinator',
    defaultRoute: '/gaps',
    theme: {
      accentHex: '#9a3412',
      tintBgHex: '#fdf1ec',
      tintBorderHex: '#ecc2b3',
    },
    navLabels: {
      intake: 'Intake',
      referrals: 'Referrals',
      capacity: 'Capacity',
      gaps: 'Regional Gaps',
      alerts: 'Coarse SOS Alerts',
      audit: 'Audit',
      admin: 'Admin',
    },
    intake: {
      eyebrow: 'Responder',
      heading: 'Responder overview',
      subtitle: 'Coarse alerts and k-anonymized demand oversight only.',
      protocolTitle: 'Responder Privacy Boundary',
      checklist: [
        'Responders see coarse region demand and alert signals only — never encrypted survivor passports.',
      ],
      highlightScopes: [],
      redeemButton: 'Redeem',
      emptyQueue: 'Not applicable for responder role.',
      quickReplies: [],
    },
    referrals: {
      heading: 'Referrals',
      subtitle: 'Managed by service desks.',
      recommendedTypes: [],
      recommendedHeading: 'Recommended',
    },
    capacity: {
      heading: 'Capacity',
      subtitle: 'Managed by individual organizations.',
      options: {
        available: { label: 'Available', hint: '' },
        limited: { label: 'Limited', hint: '' },
        full: { label: 'Full', hint: '' },
        paused: { label: 'Paused', hint: '' },
      },
    },
  },

  admin: {
    role: 'admin',
    portalTitle: 'Platform Admin Console',
    roleLabel: 'System Administrator',
    defaultRoute: '/admin',
    theme: {
      accentHex: '#334155',
      tintBgHex: '#f1f5f9',
      tintBorderHex: '#cbd5e1',
    },
    navLabels: {
      intake: 'All Desk Intake',
      referrals: 'All Referrals',
      capacity: 'Service Capacity',
      gaps: 'Regional Gaps',
      alerts: 'Coarse Alerts',
      audit: 'Audit Log',
      admin: 'Org & Staff Admin',
      organizations: 'Organizations',
      plans: 'Plans & Features',
      paymentsAdmin: 'Payments',
    },
    intake: {
      eyebrow: 'Admin Oversight',
      heading: 'Cross-organization intake monitor',
      subtitle:
        'Administrator view across registered services. Ciphertext still decrypts only with survivor out-of-band key.',
      protocolTitle: 'Platform Governance Rules',
      checklist: [
        'Verify partner organizations and staff accounts inside Org & Staff Admin.',
        'Monitor event-only Audit Logs for lockouts, RBAC denials, or anomalous access.',
        'Ensure zero plaintext survivor data or PII ever enters audit logs or service metadata.',
      ],
      highlightScopes: ['triage_summary', 'medical', 'safety_plan', 'legal_needs', 'evidence_ref'],
      redeemButton: 'Redeem passport (Admin)',
      emptyQueue: 'No passports in system queue.',
      quickReplies: [],
    },
    referrals: {
      heading: 'System-wide warm referrals',
      subtitle: 'Monitor inter-organization referral status across all registered services.',
      recommendedTypes: ['one_stop_centre', 'shelter', 'free_legal_aid', 'psychosocial'],
      recommendedHeading: 'Registered organizations',
    },
    capacity: {
      heading: 'Service capacity override',
      subtitle: 'Capacity status for your assigned anchor organization.',
      options: {
        available: { label: 'Available', hint: 'Accepting referrals and walk-ins.' },
        limited: { label: 'Limited', hint: 'Urgent cases prioritized.' },
        full: { label: 'Full', hint: 'Waitlist / overflow routing.' },
        paused: { label: 'Paused', hint: 'Temporarily paused.' },
      },
    },
  },
  org_user: {
    role: 'org_user',
    portalTitle: 'Partner Organization Portal',
    roleLabel: 'Partner Organization',
    defaultRoute: '/license',
    theme: {
      accentHex: '#1b4332',
      tintBgHex: '#dfeae2',
      tintBorderHex: '#c2d6c8',
    },
    navLabels: {
      intake: 'Referral Intake',
      consultants: 'Consultant Desk',
      referrals: 'Referrals',
      capacity: 'Live Capacity',
      gaps: 'Gaps',
      alerts: 'Alerts',
      audit: 'Audit',
      admin: 'Admin',
      license: 'Partner Licence',
    },
    intake: {
      eyebrow: 'Partner Intake',
      heading: 'Consented Tell-once Passport queue',
      subtitle: 'Redeem survivor codes in private and coordinate consented referrals.',
      protocolTitle: 'Partner Intake Checklist',
      checklist: [
        'Only redeem Tell-once Passports with explicit survivor code sharing.',
        'Keep clinical and legal notes out of server logs.',
      ],
      highlightScopes: ['triage_summary', 'referral_routing'],
      redeemButton: 'Redeem passport',
      emptyQueue: 'No passports waiting in queue.',
      quickReplies: [],
    },
    referrals: {
      heading: 'Partner referrals',
      subtitle: 'Track incoming and outgoing consented referrals.',
      recommendedTypes: ['one_stop_centre', 'shelter', 'free_legal_aid', 'psychosocial'],
      recommendedHeading: 'Verified partners',
    },
    capacity: {
      heading: 'Live capacity status',
      subtitle: 'Keep your availability accurate for survivor routing.',
      options: {
        available: { label: 'Available', hint: 'Accepting referrals.' },
        limited: { label: 'Limited', hint: 'Urgent cases prioritized.' },
        full: { label: 'Full', hint: 'Waitlist / overflow routing.' },
        paused: { label: 'Paused', hint: 'Temporarily paused.' },
      },
    },
  },
};
