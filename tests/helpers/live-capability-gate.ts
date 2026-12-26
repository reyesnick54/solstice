import {
  createActivationStoreWithActiveCapabilities,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

/** Injectable activation-store gate for live-capability tests (never used in production deploy). */
export function liveGateFor(capabilityIds: readonly string[]): ResolveLiveCapabilitiesOptions {
  return Object.freeze({
    activationStore: createActivationStoreWithActiveCapabilities(capabilityIds),
  });
}