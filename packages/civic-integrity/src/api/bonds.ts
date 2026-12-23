import { CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS } from '../claim-engine/params.ts';
import type { ChallengeBondPort } from '../claim-engine/ports.ts';

export type EscrowLockRegistry = Readonly<{
  readonly hasEscrowLock: (input: {
    readonly challengerMemberId: string;
    readonly lockId: string;
    readonly amountMinor: bigint;
  }) => boolean;
}>;

export function challengeBondPortFromEscrowRegistry(registry: EscrowLockRegistry): ChallengeBondPort {
  return Object.freeze({
    requireLockedBond: (expected) =>
      registry.hasEscrowLock({
        challengerMemberId: expected.challengerMemberId,
        lockId: expected.lockId,
        amountMinor: expected.amountMinor,
      }),
  });
}

export const CIP_MIN_CHALLENGE_BOND_MINOR = CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS;