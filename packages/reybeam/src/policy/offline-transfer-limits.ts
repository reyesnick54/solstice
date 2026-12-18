import type { Money } from '@solstice/money';

/** Per-device offline transfer cap for simulation policy (USD minor units). */
export const REYBEAM_PER_DEVICE_TRANSFER_CAP_MINOR = 100_000n;

/** Maximum ReyBeam payment beams allowed per device sync window (simulation). */
export const REYBEAM_MAX_BEAMS_PER_SYNC_WINDOW = 10;

export type ReyBeamOfflineDelegationStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'MISSING';

export type ReyBeamOfflineTransferPolicyObservation = Readonly<{
  readonly device_id: string;
  readonly device_spend_minor_before: bigint;
  readonly beams_in_sync_window: number;
  readonly delegation_status: ReyBeamOfflineDelegationStatus;
  readonly corridor_id?: string;
  readonly corridor_simulation_enabled?: boolean;
}>;

export type ReyBeamOfflinePolicyFactProjection = Readonly<{
  readonly deviceId: string;
  readonly deviceSpendMinorBeforeUnits: string;
  readonly deviceSpendAfterMinorUnits: string;
  readonly perDeviceCapMinorUnits: string;
  readonly beamsInSyncWindow: number;
  readonly maxBeamsPerSyncWindow: number;
  readonly delegationActive: boolean;
}>;

export function projectReyBeamOfflinePolicyFacts(
  amount: Money,
  observation: ReyBeamOfflineTransferPolicyObservation,
): ReyBeamOfflinePolicyFactProjection {
  const transferMinor = amount.minorUnits;
  const after = observation.device_spend_minor_before + transferMinor;
  return Object.freeze({
    deviceId: observation.device_id,
    deviceSpendMinorBeforeUnits: observation.device_spend_minor_before.toString(),
    deviceSpendAfterMinorUnits: after.toString(),
    perDeviceCapMinorUnits: REYBEAM_PER_DEVICE_TRANSFER_CAP_MINOR.toString(),
    beamsInSyncWindow: observation.beams_in_sync_window,
    maxBeamsPerSyncWindow: REYBEAM_MAX_BEAMS_PER_SYNC_WINDOW,
    delegationActive: observation.delegation_status === 'ACTIVE',
  });
}

/** Merges canonical ReyBeam offline policy observations into Kernel submission facts. */
export function withReyBeamOfflinePolicyFacts(
  baseFacts: Record<string, unknown>,
  amount: Money,
  observation: ReyBeamOfflineTransferPolicyObservation,
): Record<string, unknown> {
  const reybeamOffline = projectReyBeamOfflinePolicyFacts(amount, observation);
  return Object.freeze({
    ...baseFacts,
    ...(observation.corridor_id !== undefined ? { corridorId: observation.corridor_id } : {}),
    ...(observation.corridor_simulation_enabled !== undefined
      ? { corridorSimulationEnabled: observation.corridor_simulation_enabled }
      : {}),
    reybeamOffline,
  });
}

export function perDeviceCapWouldBeExceeded(
  transferMinor: bigint,
  deviceSpendMinorBefore: bigint,
): boolean {
  const cap = REYBEAM_PER_DEVICE_TRANSFER_CAP_MINOR;
  return transferMinor > cap || deviceSpendMinorBefore + transferMinor > cap;
}

/** Policy reason codes enforced by the Compliance Kernel jurisdiction packs for ReyBeam offline transfer. */
export const REYBEAM_OFFLINE_POLICY_REASON_CODES = Object.freeze({
  DEVICE_CAP: 'REYBEAM_OFFLINE_DEVICE_CAP_EXCEEDED',
  SYNC_WINDOW: 'REYBEAM_OFFLINE_SYNC_WINDOW_COUNT_EXCEEDED',
  DELEGATION: 'REYBEAM_OFFLINE_DELEGATION_INVALID',
  CORRIDOR: 'REYBEAM_OFFLINE_CORRIDOR_DEFAULT_DENY',
});

export function withDefaultReyBeamOfflinePolicyFacts(
  baseFacts: Record<string, unknown>,
  amount: Money,
  deviceId: string,
  overrides: Partial<ReyBeamOfflineTransferPolicyObservation> = {},
): Record<string, unknown> {
  return withReyBeamOfflinePolicyFacts(baseFacts, amount, {
    device_id: deviceId,
    device_spend_minor_before: 0n,
    beams_in_sync_window: 0,
    delegation_status: 'ACTIVE',
    ...overrides,
  });
}