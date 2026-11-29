import type { UtcInstant } from '../../../domain/src/time.ts';

/**
 * Qualified recovery replaces communication credentials; does not unlock historical ciphertext for relays.
 */
export type SeiIdentityRecoveryOutcome = {
  readonly recoveryId: string;
  readonly identityId: string;
  readonly newCommunicationKeyIds: readonly string[];
  readonly recoveredAt: UtcInstant;
  readonly relayHistoricalAccessGranted: false;
  readonly financialKeysRotated: false;
};

export function completeQualifiedSeiRecovery(input: {
  readonly recoveryId: string;
  readonly identityId: string;
  readonly newCommunicationKeyIds: readonly string[];
  readonly recoveredAt: UtcInstant;
  readonly qualifiedRecoveryApproved: boolean;
}): SeiIdentityRecoveryOutcome | { readonly code: 'RECOVERY_NOT_QUALIFIED' } {
  if (!input.qualifiedRecoveryApproved) {
    return { code: 'RECOVERY_NOT_QUALIFIED' };
  }
  return Object.freeze({
    recoveryId: input.recoveryId,
    identityId: input.identityId,
    newCommunicationKeyIds: Object.freeze([...input.newCommunicationKeyIds]),
    recoveredAt: input.recoveredAt,
    relayHistoricalAccessGranted: false,
    financialKeysRotated: false,
  });
}