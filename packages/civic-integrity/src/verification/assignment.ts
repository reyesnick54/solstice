import { createHash } from 'node:crypto';

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import type { CipClaimKind } from '../claim-engine/taxonomy.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import { compareCodeUnits } from './fixed.ts';
import type { EpochPseudonym, EpochRegistration } from './identity.ts';
import type { VerifierTier } from './params.ts';

export type AssignableClaim = Readonly<{
  readonly claimId: string;
  readonly claimKind: CipClaimKind;
  readonly subjectId: string;
  readonly languages: readonly string[];
  readonly proposerPseudonym?: string;
  readonly curatorPseudonym?: string;
  readonly rebuttalAuthorPseudonym?: string;
  readonly challengerPseudonym?: string;
}>;

export type AssignmentRow = Readonly<{
  readonly claimId: string;
  readonly epochPseudonym: EpochPseudonym;
  /** Blind-assignment draw key (lowest keys win); not an institution rank (I4). */
  readonly drawKey: bigint;
}>;

export type AssignmentEpochRecord = Readonly<{
  readonly epoch: string;
  readonly beaconDigest: string;
  readonly assignments: readonly AssignmentRow[];
  readonly assignmentsRootDigest: string;
  readonly shortfallClaims: readonly string[];
}>;

const TIER_RANK: Record<VerifierTier, number> = { BASIC: 1, ESTABLISHED: 2 };
const KIND_MIN_TIER: Partial<Record<CipClaimKind, VerifierTier>> = Object.freeze({
  FACT: 'BASIC',
  VIEW: 'ESTABLISHED',
});

export function assignRank(input: {
  readonly beaconDigest: string;
  readonly epochPseudonym: EpochPseudonym;
  readonly claimId: string;
}): bigint {
  const seed = civicDomainDigest(
    'sunrey/civic/assign/v1',
    Buffer.concat([
      encodeString(input.beaconDigest),
      encodeString(input.epochPseudonym),
      encodeString(input.claimId),
    ]),
  );
  const hash = createHash('sha256').update(Buffer.from(seed, 'hex')).digest();
  let value = 0n;
  for (let i = 0; i < 8; i += 1) {
    value = (value << 8n) | BigInt(hash[i]!);
  }
  return value;
}

function eligible(
  claim: AssignableClaim,
  registrant: EpochRegistration,
): boolean {
  const tier = registrant.credential.body.tier;
  const minTier = KIND_MIN_TIER[claim.claimKind] ?? 'BASIC';
  if (TIER_RANK[tier] < TIER_RANK[minTier]) {
    return false;
  }
  if (registrant.subjectConflicts.includes(claim.subjectId)) {
    return false;
  }
  if (!claim.languages.some((lang) => registrant.languages.includes(lang))) {
    return false;
  }
  const psi = registrant.epochPseudonym;
  const blocked = [
    claim.proposerPseudonym,
    claim.curatorPseudonym,
    claim.rebuttalAuthorPseudonym,
    claim.challengerPseudonym,
  ];
  if (blocked.some((value) => value && value === psi)) {
    return false;
  }
  return true;
}

export function buildAssignments(input: {
  readonly epoch: string;
  readonly beaconDigest: string;
  readonly k: number;
  readonly claims: readonly AssignableClaim[];
  readonly registry: readonly EpochRegistration[];
}): AssignmentEpochRecord {
  const assignments: AssignmentRow[] = [];
  const shortfallClaims: string[] = [];

  for (const claim of [...input.claims].sort((a, b) => compareCodeUnits(a.claimId, b.claimId))) {
    const ranked: AssignmentRow[] = [];
    for (const registrant of input.registry) {
      if (registrant.epoch !== input.epoch) {
        continue;
      }
      if (!eligible(claim, registrant)) {
        continue;
      }
      ranked.push({
        claimId: claim.claimId,
        epochPseudonym: registrant.epochPseudonym,
        drawKey: assignRank({
          beaconDigest: input.beaconDigest,
          epochPseudonym: registrant.epochPseudonym,
          claimId: claim.claimId,
        }),
      });
    }
    ranked.sort(
      (a, b) =>
        (a.drawKey < b.drawKey ? -1 : a.drawKey > b.drawKey ? 1 : 0) ||
        compareCodeUnits(a.epochPseudonym, b.epochPseudonym),
    );
    const picked = ranked.slice(0, input.k);
    if (picked.length < input.k) {
      shortfallClaims.push(claim.claimId);
    }
    assignments.push(...picked);
  }

  const sortedRows = [...assignments].sort(
    (a, b) => compareCodeUnits(a.claimId, b.claimId) || (a.drawKey < b.drawKey ? -1 : a.drawKey > b.drawKey ? 1 : 0),
  );
  const leafDigests = sortedRows.map((row) =>
    civicDomainDigest(
      'sunrey/civic/assignment_leaf/v1',
      Buffer.concat([
        encodeString(row.claimId),
        encodeString(row.epochPseudonym),
        encodeString(row.drawKey.toString()),
      ]),
    ),
  );
  return Object.freeze({
    epoch: input.epoch,
    beaconDigest: input.beaconDigest,
    assignments: Object.freeze(sortedRows),
    assignmentsRootDigest: civicEvidenceBatchRoot(leafDigests),
    shortfallClaims: Object.freeze(shortfallClaims.sort(compareCodeUnits)),
  });
}

export function isAssigned(record: AssignmentEpochRecord, claimId: string, epochPseudonym: EpochPseudonym): boolean {
  return record.assignments.some((row) => row.claimId === claimId && row.epochPseudonym === epochPseudonym);
}

export function rederiveAssignments(
  beaconDigest: string,
  registry: readonly EpochRegistration[],
  claims: readonly AssignableClaim[],
  epoch: string,
  k: number,
): AssignmentEpochRecord {
  return buildAssignments({ epoch, beaconDigest, k, claims, registry });
}