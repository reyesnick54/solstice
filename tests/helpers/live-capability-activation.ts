import {
  createActiveCapabilityActivationStore,
  type CapabilityActivationStore,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

export function liveCapabilityTestStore(capabilityIds: readonly string[]): CapabilityActivationStore {
  return createActiveCapabilityActivationStore(capabilityIds);
}

export function liveCapabilityTestOptions(
  capabilityIds: readonly string[],
): ResolveLiveCapabilitiesOptions {
  return { activationStore: liveCapabilityTestStore(capabilityIds) };
}