/**
 * Work-indexed epoch emission distribution (EMIT_EPOCH). Integer allocations only.
 */

import {
  SKYREY_COIN_ID,
  SKYREY_EMIT_EPOCH_OP,
  SKYREY_EMIT_EPOCH_POLICY,
  SKYREY_EPOCH_ISSUER,
} from './constants.ts';

export type EpochAllocation = {
  readonly recipient: string;
  readonly quantity: string;
};

export type EmitEpochDistribution = {
  readonly epochId: string;
  readonly allocations: readonly EpochAllocation[];
};

export type EmitEpochDistributionWire = {
  readonly epoch_id: string;
  readonly allocations: readonly EpochAllocation[];
};

export function parseEmitEpochDistributionWire(raw: unknown): EmitEpochDistribution | { readonly code: 'SCHEMA_INVALID' } {
  if (!raw || typeof raw !== 'object') {
    return { code: 'SCHEMA_INVALID' };
  }
  const row = raw as EmitEpochDistributionWire;
  if (typeof row.epoch_id !== 'string' || row.epoch_id.length === 0) {
    return { code: 'SCHEMA_INVALID' };
  }
  if (!Array.isArray(row.allocations) || row.allocations.length === 0) {
    return { code: 'SCHEMA_INVALID' };
  }
  const allocations: EpochAllocation[] = [];
  for (const entry of row.allocations) {
    if (!entry || typeof entry.recipient !== 'string' || entry.recipient.length === 0) {
      return { code: 'SCHEMA_INVALID' };
    }
    if (typeof entry.quantity !== 'string' || !/^\d+$/.test(entry.quantity) || entry.quantity === '0') {
      return { code: 'SCHEMA_INVALID' };
    }
    allocations.push(Object.freeze({ recipient: entry.recipient, quantity: entry.quantity }));
  }
  return Object.freeze({ epochId: row.epoch_id, allocations: Object.freeze(allocations) });
}

export function totalEmitEpochQuantity(distribution: EmitEpochDistribution): bigint {
  let sum = 0n;
  for (const row of distribution.allocations) {
    sum += BigInt(row.quantity);
  }
  if (sum <= 0n) {
    throw new TypeError('emit epoch total must be positive');
  }
  return sum;
}

export function emitEpochRpcMetadata(distribution: EmitEpochDistribution): Readonly<{
  readonly op: typeof SKYREY_EMIT_EPOCH_OP;
  readonly assetId: typeof SKYREY_COIN_ID;
  readonly issuancePolicy: typeof SKYREY_EMIT_EPOCH_POLICY;
  readonly issuer: typeof SKYREY_EPOCH_ISSUER;
  readonly epochId: string;
  readonly totalQuantity: string;
}> {
  return Object.freeze({
    op: SKYREY_EMIT_EPOCH_OP,
    assetId: SKYREY_COIN_ID,
    issuancePolicy: SKYREY_EMIT_EPOCH_POLICY,
    issuer: SKYREY_EPOCH_ISSUER,
    epochId: distribution.epochId,
    totalQuantity: totalEmitEpochQuantity(distribution).toString(),
  });
}