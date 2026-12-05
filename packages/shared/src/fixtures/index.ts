import type {
  AiClassifyResponse,
  AlertCreateResponse,
  HealthResponse,
  PassportCreateResponse,
  PassportRevokeResponse,
  PassportStatusResponse,
  ReceiptPublicKeyResponse,
  ReceiptSignResponse,
  Service,
  ServiceDetailResponse,
  ServiceListResponse,
  SmsInboundResponse,
  UssdResponse,
} from '../schemas/index.js';

export const SYNTHETIC_SERVICES_FIXTURE: readonly Service[] = [
  {
    id: 'svc-synthetic-001',
    type: 'health_facility',
    names: {
      en: 'Synthetic Demo Health Centre A (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region A',
    zone: 'Synthetic Zone 1',
    woreda: 'Synthetic Woreda 01',
    landmark: 'SYNTHETIC landmark placeholder A',
    phone_public: 'SYNTHETIC-0000',
    hours: '24/7 (SYNTHETIC)',
    languages: ['en', 'am'],
    female_staff: true,
    accessibility: ['step_free_entry'],
    capacity_status: 'available',
    source: 'SYNTHETIC_SEED',
    verified_by: null,
    verified_at: null,
    synthetic: true,
    content_ids: ['care-placeholder-01'],
  },
  {
    id: 'svc-synthetic-002',
    type: 'shelter',
    names: {
      en: 'Synthetic Demo Safe Shelter B (SYNTHETIC)',
      am: 'TODO_REVIEW',
      om: 'TODO_REVIEW',
      ti: 'TODO_REVIEW',
    },
    region: 'Synthetic Region B',
    zone: 'Synthetic Zone 2',
    woreda: 'Synthetic Woreda 02',
    landmark: 'SYNTHETIC landmark placeholder B',
    phone_public: 'SYNTHETIC-0001',
    hours: '08:00-18:00 (SYNTHETIC)',
    languages: ['en', 'om'],
    female_staff: true,
    accessibility: [],
    capacity_status: 'limited',
    source: 'SYNTHETIC_SEED',
    verified_by: null,
    verified_at: null,
    synthetic: true,
    content_ids: ['rightnow-placeholder-01'],
  },
];

export const PUBLIC_ROUTE_FIXTURES = {
  health: {
    status: 'ok',
  } satisfies HealthResponse,

  services: {
    items: [...SYNTHETIC_SERVICES_FIXTURE],
    total: SYNTHETIC_SERVICES_FIXTURE.length,
    page: 1,
    limit: 20,
    synthetic: true,
  } satisfies ServiceListResponse,

  serviceDetail: {
    service: SYNTHETIC_SERVICES_FIXTURE[0]!,
  } satisfies ServiceDetailResponse,

  passportCreate: {
    id: '00000000-0000-4000-8000-000000000001',
    code: '2A3B4C',
    expiresAt: '2026-12-05T12:00:00.000Z',
    revokeToken: 'SYNTHETIC_REVOKE_TOKEN_PLACEHOLDER_32CHARS',
  } satisfies PassportCreateResponse,

  passportStatus: {
    status: 'issued',
    expiresAt: '2026-12-05T12:00:00.000Z',
    updatedAt: '2026-12-04T12:00:00.000Z',
  } satisfies PassportStatusResponse,

  passportRevoke: {
    id: '00000000-0000-4000-8000-000000000001',
    status: 'revoked',
    revokedAt: '2026-12-04T12:05:00.000Z',
  } satisfies PassportRevokeResponse,

  aiClassify: {
    mode: 'disabled',
    message: 'Server AI classification is disabled; use on-device rules engine.',
    category: 'unknown',
    danger: false,
    confidence: 0,
    contentIds: [],
    script: 'latin',
    language: 'en',
  } satisfies AiClassifyResponse,

  receiptSign: {
    hash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    signedAt: '2026-12-04T12:00:00.000Z',
    keyId: 'synthetic-dev-key-1',
    signature: 'SYNTHETIC_ED25519_SIGNATURE_BASE64',
  } satisfies ReceiptSignResponse,

  receiptPublicKey: {
    keyId: 'synthetic-dev-key-1',
    algorithm: 'Ed25519',
    publicKeyPem: '-----BEGIN PUBLIC KEY-----\nSYNTHETIC_PLACEHOLDER_KEY\n-----END PUBLIC KEY-----',
  } satisfies ReceiptPublicKeyResponse,

  ussd: {
    simulated: true,
    directive: 'CON',
    message: 'SIMULATED USSD MENU (SYNTHETIC)\n1. Support options\n2. Synthetic directory',
    contentIds: ['rightnow-placeholder-01'],
  } satisfies UssdResponse,

  smsInbound: {
    simulated: true,
    reply: 'SIMULATED SMS REPLY (SYNTHETIC): Placeholder info only. Not monitored.',
    contentIds: ['rightnow-placeholder-01'],
  } satisfies SmsInboundResponse,

  alertCreate: {
    id: '00000000-0000-4000-8000-000000000002',
    kind: 'checkin',
    regionCoarse: 'Synthetic Region A',
    status: 'open',
    simulated: true,
    notice: 'SIMULATED ALERT: Visible to opted-in demo responders only. No automatic dispatch.',
    createdAt: '2026-12-04T12:00:00.000Z',
  } satisfies AlertCreateResponse,
} as const;
