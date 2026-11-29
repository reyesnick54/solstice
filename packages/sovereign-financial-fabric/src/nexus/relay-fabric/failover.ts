import type { NexusRelayNode } from './relay-node.ts';
import type { RelaySelectionCriteria } from './types.ts';
import { selectRelays } from './selection.ts';
import type { RelayOperatorRegistry } from './registry.ts';

export type FailoverPlan = {
  readonly primaryRelayId: string;
  readonly secondaryRelayIds: readonly string[];
};

export function planRelayFailover(input: {
  readonly registry: RelayOperatorRegistry;
  readonly criteria: RelaySelectionCriteria;
  readonly primaryRelayId: string;
}): FailoverPlan {
  const candidates = selectRelays(input.registry.listAdmitted(), input.criteria);
  const secondaryRelayIds = candidates
    .map((row) => row.relay.relayId)
    .filter((relayId) => relayId !== input.primaryRelayId)
    .slice(0, 3);
  return Object.freeze({ primaryRelayId: input.primaryRelayId, secondaryRelayIds });
}

export function pickHealthyRelay(nodes: readonly NexusRelayNode[], preferredIds: readonly string[]): NexusRelayNode | null {
  for (const id of preferredIds) {
    const node = nodes.find((row) => row.record.relayId === id && row.isHealthy());
    if (node) {
      return node;
    }
  }
  return nodes.find((row) => row.isHealthy()) ?? null;
}