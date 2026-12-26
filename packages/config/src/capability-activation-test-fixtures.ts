import {
  createCapabilityActivationStore,
  type CapabilityActivationRecord,
  type CapabilityActivationStore,
} from './capability-activation-state-machine.ts';

/** Fixture store with P11.7 ACTIVE records for injected live-capability tests. */
export function capabilityActivationStoreWithActiveIds(
  ids: readonly string[],
): CapabilityActivationStore {
  const initial: Record<string, CapabilityActivationRecord> = {};
  for (const capabilityId of ids) {
    initial[capabilityId] = Object.freeze({
      capabilityId,
      state: 'ACTIVE',
      evidenceDigests: null,
      proposerId: null,
      approvals: Object.freeze([]),
      scheduledAtUtc: null,
      vetoApproverId: null,
      transitionCount: 0,
    });
  }
  return createCapabilityActivationStore(initial);
}