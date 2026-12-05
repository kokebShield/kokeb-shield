import type { PassportStatus } from '@safe-path/shared';

const ALLOWED_TRANSITIONS = new Map<PassportStatus, ReadonlySet<PassportStatus>>([
  ['issued', new Set(['redeemed', 'expired', 'revoked'])],
  ['redeemed', new Set(['accepted', 'referred', 'closed', 'expired', 'revoked'])],
  ['accepted', new Set(['referred', 'closed', 'expired', 'revoked'])],
  ['referred', new Set(['accepted', 'closed', 'expired', 'revoked'])],
  ['closed', new Set()],
  ['expired', new Set()],
  ['revoked', new Set()],
]);

export function canTransitionPassportStatus(from: PassportStatus, to: PassportStatus): boolean {
  return ALLOWED_TRANSITIONS.get(from)?.has(to) ?? false;
}

export function assertValidPassportTransition(from: PassportStatus, to: PassportStatus): void {
  if (!canTransitionPassportStatus(from, to)) {
    throw new InvalidPassportTransitionError(from, to);
  }
}

export class InvalidPassportTransitionError extends Error {
  readonly fromStatus: PassportStatus;
  readonly toStatus: PassportStatus;

  constructor(from: PassportStatus, to: PassportStatus) {
    super(`Invalid passport status transition from ${from} to ${to}`);
    this.name = 'InvalidPassportTransitionError';
    this.fromStatus = from;
    this.toStatus = to;
  }
}
