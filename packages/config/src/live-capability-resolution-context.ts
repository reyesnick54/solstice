/**
 * Test-only async context for injecting a capability activation store into live
 * resolution without weakening production gates. Production code never sets this.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

import {
  createCapabilityActivationStore,
  type CapabilityActivationRecord,
  type CapabilityActivationStore,
} from './capability-activation-state-machine.ts';
import type { ResolveLiveCapabilitiesOptions } from './live-capabilities.ts';

const resolutionContext = new AsyncLocalStorage<ResolveLiveCapabilitiesOptions>();

export function liveCapabilityResolutionContextStore(): CapabilityActivationStore | undefined {
  return resolutionContext.getStore()?.activationStore;
}

export function capabilityActivationStoreWithActive(ids: readonly string[]): CapabilityActivationStore {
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

export function runWithLiveCapabilityResolutionOptions<T>(
  options: ResolveLiveCapabilitiesOptions,
  fn: () => T,
): T {
  return resolutionContext.run(options, fn);
}