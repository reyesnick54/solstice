import { createHash } from 'node:crypto';

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

/** Beacon-derived seed per verifier, through the civic codec (length-prefixed, domain-tagged). */
function rngSeed(beaconDigest: string, epochPseudonym: string): Uint8Array {
  return Buffer.from(
    civicDomainDigest(
      'sunrey/civic/gold_task_seed/v1',
      Buffer.concat([encodeString(beaconDigest), encodeString(epochPseudonym)]),
    ),
    'hex',
  );
}

import { civicRecordDigest } from '../codec/hash.ts';
import { type AssignableClaim, type AssignmentEpochRecord } from './assignment.ts';
import { DetRng, ONE, compareCodeUnits } from './fixed.ts';
import type { EpochVerifierRegistration } from './identity.ts';

export type GoldTaskItem = Readonly<{
  readonly claimId: string;
  readonly adjudicatedOutcome: 'CORROBORATED' | 'DISPUTED';
}>;

export const VERIFIER_GOLD_POOL_SPLIT_DOMAIN = 'sunrey/civic/verifier_gold_pool_split/v1' as const;

export type VerifierGoldPoolManifest = Readonly<{
  readonly poolVersion: string;
  readonly poolDigest: string;
  readonly splitDomain: typeof VERIFIER_GOLD_POOL_SPLIT_DOMAIN;
  readonly items: readonly GoldTaskItem[];
  readonly manifestDigest: string;
}>;

export function buildVerifierGoldPoolManifest(input: {
  readonly poolVersion: string;
  readonly items: readonly GoldTaskItem[];
}): VerifierGoldPoolManifest {
  const items = Object.freeze(
    [...input.items].sort((a, b) => compareCodeUnits(a.claimId, b.claimId)).map((item) => Object.freeze(item)),
  );
  const poolDigest = civicRecordDigest('sunrey/civic/verifier_gold_pool/v1', {
    poolVersion: input.poolVersion,
    items: items.map((item) => ({ claimId: item.claimId, adjudicatedOutcome: item.adjudicatedOutcome })),
  });
  const manifestDigest = civicRecordDigest('sunrey/civic/verifier_gold_pool_manifest/v1', {
    poolVersion: input.poolVersion,
    poolDigest,
    splitDomain: VERIFIER_GOLD_POOL_SPLIT_DOMAIN,
  });
  return Object.freeze({
    poolVersion: input.poolVersion,
    poolDigest,
    splitDomain: VERIFIER_GOLD_POOL_SPLIT_DOMAIN,
    items,
    manifestDigest,
  });
}

/**
 * The verifier gold pool must never overlap the Wave 5 gold sets: no shared item id and no shared
 * snapshot or claim reference. Checked item by item (a different domain string alone proves nothing).
 */
export function goldPoolDisjointFromCalibrationSplit(
  manifest: VerifierGoldPoolManifest,
  wave5ItemRefs: ReadonlySet<string>,
): boolean {
  return manifest.items.every((item) => !wave5ItemRefs.has(item.claimId));
}

export function goldTaskAssignableClaims(manifest: VerifierGoldPoolManifest): readonly AssignableClaim[] {
  return manifest.items.map((item) =>
    Object.freeze({
      claimId: item.claimId,
      claimKind: 'FACT' as const,
      subjectId: `gold.subject.${item.claimId}`,
      languages: Object.freeze(['en']),
    }),
  );
}

export function shouldInjectGoldTask(
  beaconDigest: string,
  epochPseudonym: string,
  goldRateQ32: bigint,
): boolean {
  const rng = new DetRng('sunrey/civic/gold-mix/v1', rngSeed(beaconDigest, epochPseudonym));
  return rng.below(ONE) < goldRateQ32;
}

export function pickGoldAssignmentForVerifier(input: {
  readonly goldRecord: AssignmentEpochRecord;
  readonly epochPseudonym: string;
  readonly beaconDigest: string;
}): AssignmentEpochRecord['assignments'][number] | undefined {
  const candidates = input.goldRecord.assignments.filter((row) => row.epochPseudonym === input.epochPseudonym);
  if (candidates.length === 0) {
    return undefined;
  }
  const rng = new DetRng('sunrey/civic/gold-pick/v1', rngSeed(input.beaconDigest, input.epochPseudonym));
  return candidates[Number(rng.below(BigInt(candidates.length)))];
}

export function goldTaskAssignmentIndistinguishable(apiRow: Record<string, unknown>): boolean {
  const forbidden = ['isGold', 'goldTask', 'adjudicatedOutcome', 'evaluationSplit'];
  return !forbidden.some((key) => key in apiRow);
}

export function deterministicGoldPoolItemId(seed: string): string {
  const hex = createHash('sha256').update(`${VERIFIER_GOLD_POOL_SPLIT_DOMAIN}|${seed}`).digest('hex');
  return `civic.gold.${hex.slice(0, 16)}`;
}
