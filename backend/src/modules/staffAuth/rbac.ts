import type { StaffRole } from '@safe-path/shared';

export type StaffPermission =
  | 'passport:redeem'
  | 'intake:read'
  | 'passport:status:update'
  | 'referral:create'
  | 'referral:update'
  | 'capacity:update'
  | 'gaps:read'
  | 'alerts:read'
  | 'alerts:update'
  | 'audit:read'
  | 'staff:manage'
  | 'service:manage';

const CLINICAL_SUPPORT_PERMS = [
  'passport:redeem',
  'intake:read',
  'passport:status:update',
  'referral:create',
  'referral:update',
  'capacity:update',
] as const;

const ROLE_PERMISSIONS = new Map<StaffRole, ReadonlySet<StaffPermission>>([
  ['nurse', new Set(CLINICAL_SUPPORT_PERMS)],
  ['shelter_coordinator', new Set(CLINICAL_SUPPORT_PERMS)],
  ['legal_officer', new Set(CLINICAL_SUPPORT_PERMS)],
  ['counsellor', new Set(CLINICAL_SUPPORT_PERMS)],
  ['org_user', new Set(CLINICAL_SUPPORT_PERMS)],
  ['responder', new Set(['gaps:read', 'alerts:read', 'alerts:update'])],
  [
    'admin',
    new Set([
      ...CLINICAL_SUPPORT_PERMS,
      'gaps:read',
      'alerts:read',
      'alerts:update',
      'audit:read',
      'staff:manage',
      'service:manage',
    ]),
  ],
]);

export function hasStaffPermission(role: StaffRole, permission: StaffPermission): boolean {
  return ROLE_PERMISSIONS.get(role)?.has(permission) ?? false;
}
