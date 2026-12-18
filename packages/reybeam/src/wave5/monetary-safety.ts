import type { ReyBeamDedupStore } from '../durable/dedup.ts';
import {
  evaluateObjectDelivery,
  tombstoneObjectKey,
  type ReyBeamDedupIdentity,
} from '../durable/dedup.ts';
import type { UtcInstant } from '@solstice/domain';

/** Default per-device offline transfer cap for simulation release (USD minor units). */
export const REYBEAM_DEFAULT_PER_DEVICE_TRANSFER_CAP_MINOR = 100_000n;

export type ReyBeamPerDeviceCapCheck = Readonly<{
  readonly cap_minor_units: bigint;
  readonly transfer_minor_units: bigint;
}>;

export function perDeviceCapHeld(check: ReyBeamPerDeviceCapCheck): boolean {
  return check.transfer_minor_units <= check.cap_minor_units;
}

export type ReyBeamLedgerConservationCheck = Readonly<{
  readonly total_debited_minor: bigint;
  readonly total_credited_minor: bigint;
}>;

export function ledgerConservationHolds(check: ReyBeamLedgerConservationCheck): boolean {
  return check.total_debited_minor === check.total_credited_minor;
}

export type ReyBeamDoubleSpendProbe = Readonly<{
  readonly store: ReyBeamDedupStore;
  readonly identity: ReyBeamDedupIdentity;
  readonly now: UtcInstant;
}>;

/**
 * Simulates a second settlement attempt on the same object key after a spend tombstone.
 * Returns true when the dedup layer blocks the replay (double-spend detection holds).
 */
export function doubleSpendBlocked(probe: ReyBeamDoubleSpendProbe): boolean {
  tombstoneObjectKey(probe.store, {
    object_key: probe.identity.object_key,
    envelope_digest: probe.identity.envelope_digest,
    reason: 'spent',
    tombstoned_at: probe.now,
  });
  const admission = evaluateObjectDelivery(probe.store, probe.identity);
  return admission.outcome === 'tombstoned' && admission.reason === 'spent';
}