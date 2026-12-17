/**
 * Wave 2 relay delegation — hop budget carried on store-and-forward relays.
 */

export type ReyBeamRelayDelegation = Readonly<{
  readonly relay_node_id: string;
  /** Maximum ReyBeam relay hops permitted for this delegation (inclusive budget). */
  readonly hop_limit: number;
  readonly hops_consumed: number;
}>;

export function createRelayDelegation(input: {
  relay_node_id: string;
  hop_limit: number;
  hops_consumed?: number;
}): ReyBeamRelayDelegation {
  const hop_limit = input.hop_limit;
  if (!Number.isInteger(hop_limit) || hop_limit < 0) {
    throw new TypeError('hop_limit must be a non-negative integer');
  }
  const hops_consumed = input.hops_consumed ?? 0;
  if (!Number.isInteger(hops_consumed) || hops_consumed < 0) {
    throw new TypeError('hops_consumed must be a non-negative integer');
  }
  if (hops_consumed > hop_limit) {
    throw new TypeError('hops_consumed cannot exceed hop_limit');
  }
  return Object.freeze({
    relay_node_id: input.relay_node_id,
    hop_limit,
    hops_consumed,
  });
}

export function relayHopsRemaining(delegation: ReyBeamRelayDelegation): number {
  return delegation.hop_limit - delegation.hops_consumed;
}

export function isRelayHopBudgetExhausted(delegation: ReyBeamRelayDelegation): boolean {
  return relayHopsRemaining(delegation) <= 0;
}

/** Consumes one relay hop when this node forwards without settling. */
export function consumeRelayHop(delegation: ReyBeamRelayDelegation): ReyBeamRelayDelegation {
  if (isRelayHopBudgetExhausted(delegation)) {
    throw new Error('relay hop budget is exhausted');
  }
  return Object.freeze({
    relay_node_id: delegation.relay_node_id,
    hop_limit: delegation.hop_limit,
    hops_consumed: delegation.hops_consumed + 1,
  });
}