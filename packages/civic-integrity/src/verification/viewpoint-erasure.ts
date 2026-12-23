/**
 * Wave 7 (P7.4): viewpoint erasure for durable storage.
 *
 * Bridging uses bipartite viewpoint factors (fV, fC) and voter intercepts (bV, bC) only inside the
 * verification epoch job. Operators may persist digests and gate outcomes, never the maps that carry
 * partisan structure. I3: durable stores must not enable linking identity to a viewpoint label.
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import type { GateEpochOutcome } from '../gate/runtime.ts';
import { compareCodeUnits } from './fixed.ts';
import type { VerificationEpochRootInputs } from './epoch-root.ts';
import { buildVerificationEpochRoot } from './epoch-root.ts';

export const DURABLE_VERIFICATION_EPOCH_SEAL_SCHEMA = 'cip.verification_epoch_durable_seal.v1' as const;

/** Keys that must not appear on objects written to evidence vault, graph exports, or operator DB. */
export const VIEWPOINT_FORBIDDEN_DURABLE_PROPERTY_NAMES = Object.freeze([
  'fV',
  'fC',
  'bV',
  'bC',
  'coreModel',
  'folded',
  'viewpoint',
  'viewpoints',
  'partisan',
] as const);

export type DurableVerificationEpochSealV1 = Readonly<{
  readonly schemaVersion: typeof DURABLE_VERIFICATION_EPOCH_SEAL_SCHEMA;
  readonly epochId: string;
  readonly coreModelDigest: string;
  readonly foldedModelDigest: string;
  readonly collusionRecordDigest: string;
  readonly cappedWeightsDigest: string;
  readonly verificationEpochRoot: string;
  readonly sealDigest: string;
}>;

function digestCappedWeights(weights: ReadonlyMap<string, bigint>): string {
  const rows = [...weights.entries()].sort((a, b) => compareCodeUnits(a[0], b[0]));
  const payload = Buffer.concat(
    rows.map(([psi, weight]) =>
      Buffer.concat([encodeString(psi), encodeString(weight.toString(10))]),
    ),
  );
  return civicDomainDigest('sunrey/civic/capped_weights/v1', payload);
}

/** In-memory gate output → sole durable bridging artifact (digests only). */
export function sealVerificationEpochDurable(
  epochId: string,
  outcome: GateEpochOutcome,
  rootInputs: Omit<
    VerificationEpochRootInputs,
    'epochId' | 'coreModelDigest' | 'foldedModelDigest' | 'collusionRecordDigest'
  >,
): DurableVerificationEpochSealV1 {
  const coreModelDigest = outcome.coreModel.digest;
  const foldedModelDigest = outcome.folded.digest;
  const verificationEpochRoot = buildVerificationEpochRoot({
    epochId,
    ...rootInputs,
    coreModelDigest,
    foldedModelDigest,
    collusionRecordDigest: outcome.collusionRecordDigest,
  });
  const cappedWeightsDigest = digestCappedWeights(outcome.cappedWeights);
  const body = {
    schemaVersion: DURABLE_VERIFICATION_EPOCH_SEAL_SCHEMA,
    epochId,
    coreModelDigest,
    foldedModelDigest,
    collusionRecordDigest: outcome.collusionRecordDigest,
    cappedWeightsDigest,
    verificationEpochRoot,
  };
  return Object.freeze({
    ...body,
    sealDigest: civicRecordDigest('sunrey/civic/verification_epoch_durable_seal/v1', body),
  });
}

function isForbiddenKey(key: string): boolean {
  return (VIEWPOINT_FORBIDDEN_DURABLE_PROPERTY_NAMES as readonly string[]).includes(key);
}

/**
 * Deep scan for viewpoint factor maps or full bridging models in a value slated for durable storage.
 * Returns dot-paths of every violation (empty when erasure holds).
 */
export function findViewpointMaterialPaths(value: unknown, path = '$'): readonly string[] {
  if (value === null || value === undefined) {
    return [];
  }
  if (value instanceof Map) {
    return [path];
  }
  if (typeof value !== 'object') {
    return [];
  }
  if (Array.isArray(value)) {
    const out: string[] = [];
    for (let i = 0; i < value.length; i += 1) {
      out.push(...findViewpointMaterialPaths(value[i], `${path}[${i}]`));
    }
    return out;
  }
  const record = value as Record<string, unknown>;
  const out: string[] = [];
  for (const key of Object.keys(record)) {
    if (isForbiddenKey(key)) {
      out.push(`${path}.${key}`);
      continue;
    }
    out.push(...findViewpointMaterialPaths(record[key], `${path}.${key}`));
  }
  return Object.freeze(out);
}

export function assertDurableViewpointErasure(value: unknown): void {
  const paths = findViewpointMaterialPaths(value);
  if (paths.length > 0) {
    throw new Error(`viewpoint material in durable value at ${paths.join(', ')}`);
  }
}

/** Q32 sign of a viewpoint intercept for in-epoch dispersion only; never persist the raw factor. */
export function viewpointSignQ32(factorQ32: bigint): bigint {
  if (factorQ32 > 0n) {
    return 1n << 32n;
  }
  if (factorQ32 < 0n) {
    return -(1n << 32n);
  }
  return 0n;
}