/**
 * Shared idempotency requirements for SFF 3.0 economic communication.
 */

export const SFF_IDEMPOTENCY_KEY_MIN_LENGTH = 16;
export const SFF_IDEMPOTENCY_KEY_MAX_LENGTH = 128;
export const SFF_REPLAY_NONCE_MIN_LENGTH = 12;

export type IdempotencyScope = {
  readonly actorId: string;
  readonly corridorId: string;
  readonly idempotencyKey: string;
  readonly actionType: string;
};

export function assertValidIdempotencyKey(key: string): void {
  if (typeof key !== 'string' || key.length < SFF_IDEMPOTENCY_KEY_MIN_LENGTH) {
    throw new TypeError(
      `idempotencyKey must be at least ${SFF_IDEMPOTENCY_KEY_MIN_LENGTH} characters`,
    );
  }
  if (key.length > SFF_IDEMPOTENCY_KEY_MAX_LENGTH) {
    throw new RangeError(`idempotencyKey exceeds ${SFF_IDEMPOTENCY_KEY_MAX_LENGTH} characters`);
  }
}

export function idempotencyFingerprint(scope: IdempotencyScope): string {
  assertValidIdempotencyKey(scope.idempotencyKey);
  return [
    scope.corridorId,
    scope.actorId,
    scope.actionType,
    scope.idempotencyKey,
  ].join('\u001f');
}

export type ReplayProtectionFields = {
  readonly nonce: string;
  readonly expiresAt: string;
  readonly issuedAt: string;
};

export function assertReplayProtection(fields: ReplayProtectionFields, observedAt: string): void {
  if (fields.nonce.length < SFF_REPLAY_NONCE_MIN_LENGTH) {
    throw new TypeError(`replay nonce must be at least ${SFF_REPLAY_NONCE_MIN_LENGTH} characters`);
  }
  if (observedAt > fields.expiresAt) {
    throw new Error('REPLAY_REJECTED: message expired');
  }
  if (fields.issuedAt > fields.expiresAt) {
    throw new TypeError('expiresAt must be after issuedAt');
  }
}

export type IdempotencyRecordState = 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

export type IdempotencyRecord = {
  readonly fingerprint: string;
  readonly state: IdempotencyRecordState;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
  readonly resultCommitmentId: string | null;
};

export function applyIdempotentReplay(
  existing: IdempotencyRecord,
  incomingState: IdempotencyRecordState,
  resultCommitmentId: string | null,
  now: string,
): IdempotencyRecord {
  if (existing.state === 'COMPLETED' && incomingState !== 'COMPLETED') {
    return existing;
  }
  if (existing.state === 'COMPLETED' && resultCommitmentId !== null && existing.resultCommitmentId !== resultCommitmentId) {
    throw new Error('DUPLICATE_FINANCIAL_EFFECT: conflicting result for same idempotency fingerprint');
  }
  return Object.freeze({
    ...existing,
    state: incomingState,
    lastSeenAt: now,
    resultCommitmentId: resultCommitmentId ?? existing.resultCommitmentId,
  });
}