/**
 * Test-only async context for injecting a capability activation store into live
 * resolution without weakening production gates. Production code never sets this.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

import {
  createActivationStoreWithActiveCapabilities,
  type CapabilityActivationStore,
} from './capability-activation-state-machine.ts';
import type { ResolveLiveCapabilitiesOptions } from './live-capabilities.ts';

const resolutionContext = new AsyncLocalStorage<ResolveLiveCapabilitiesOptions>();

export function liveCapabilityResolutionContextStore(): CapabilityActivationStore | undefined {
  return resolutionContext.getStore()?.activationStore;
}

export function capabilityActivationStoreWithActive(ids: readonly string[]): CapabilityActivationStore {
  return createActivationStoreWithActiveCapabilities(ids);
}

export function runWithLiveCapabilityResolutionOptions<T>(
  options: ResolveLiveCapabilitiesOptions,
  fn: () => T,
): T {
  return resolutionContext.run(options, fn);
}