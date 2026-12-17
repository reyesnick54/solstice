import type { UtcInstant } from '@solstice/domain';

/**
 * Wave 2 relay delegation: caps store-and-forward hops and permitted operating partitions.
 * Relays decrement {@link RelayDelegation.max_hops}; they never widen either bound.
 */
export type RelayDelegation = Readonly<{
  readonly max_hops: number;
  readonly issued_at: UtcInstant;
  /**
   * Partitions this object may traverse. When empty, only same-partition hops are allowed
   * (international corridors are never inferred).
   */
  readonly allowed_partitions: readonly string[];
}>;

export type RelayDelegationInput = Readonly<{
  max_hops: number;
  issued_at: UtcInstant;
  allowed_partitions?: readonly string[];
}>;

export function createRelayDelegation(input: RelayDelegationInput): RelayDelegation {
  if (!Number.isInteger(input.max_hops) || input.max_hops < 0) {
    throw new TypeError('relay delegation max_hops must be a non-negative integer');
  }
  return Object.freeze({
    max_hops: input.max_hops,
    issued_at: input.issued_at,
    allowed_partitions: Object.freeze([...(input.allowed_partitions ?? [])]),
  });
}

export function consumeRelayHop(delegation: RelayDelegation): RelayDelegation | null {
  if (delegation.max_hops <= 0) {
    return null;
  }
  return Object.freeze({
    ...delegation,
    max_hops: delegation.max_hops - 1,
  });
}

export function partitionHopAllowed(
  delegation: RelayDelegation,
  sourcePartition: string,
  targetPartition: string,
): boolean {
  if (sourcePartition === targetPartition) {
    return true;
  }
  if (delegation.allowed_partitions.length === 0) {
    return false;
  }
  return (
    delegation.allowed_partitions.includes(sourcePartition) &&
    delegation.allowed_partitions.includes(targetPartition)
  );
}