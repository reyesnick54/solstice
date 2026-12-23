import { Buffer } from 'node:buffer';

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import type { CivicGateDecisionRecordV1 } from '../codec/records.ts';
import { digestGateDecision } from '../codec/records.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import type { CoordinationFlagRecordV1 } from './types.ts';
import type { FoldedBridgingModelV1 } from './bridging/model.ts';
import { foldedBridgingModelDigest } from './bridging/model.ts';
import type { TrackRecordUpdateV1 } from './track-record.ts';

export const VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA =
  'sunrey.civic_integrity.verification_epoch_root.v1' as const;

export type VerificationEpochAnchorBundleV1 = Readonly<{
  readonly beaconRecordDigest: string;
  readonly epochRegistryRootDigest: string;
  readonly assignmentRootDigest: string;
  readonly ballotCommitmentRootDigest: string;
  readonly revealRootDigest: string;
  readonly coreMembershipDigest: string;
  readonly foldedModelDigest: string;
  readonly coordinationFlagDigest: string;
  readonly gateDecisionRecordDigests: readonly string[];
  readonly trackRecordUpdateDigests: readonly string[];
}>;

export function digestVerificationEpochComponent(label: string, payloadDigest: string): string {
  const payload = Buffer.concat([encodeString(label), encodeString(payloadDigest)]);
  return civicDomainDigest('sunrey/civic/verification_epoch_component/v1', payload);
}

function merkleRootOrdered(leafDigests: readonly string[]): string {
  if (leafDigests.length === 0) {
    return civicDomainDigest('sunrey/civic/verification_epoch_merkle_internal/v1', Buffer.from('empty', 'utf8'));
  }
  let level = [...leafDigests];
  while (level.length > 1) {
    const next: string[] = [];
    for (let index = 0; index < level.length; index += 2) {
      if (index + 1 >= level.length) {
        next.push(level[index]!);
        continue;
      }
      const payload = Buffer.concat([encodeString(level[index]!), encodeString(level[index + 1]!)]);
      next.push(civicDomainDigest('sunrey/civic/verification_epoch_merkle_internal/v1', payload));
    }
    level = next;
  }
  return level[0]!;
}

export function buildVerificationEpochRoot(bundle: VerificationEpochAnchorBundleV1): string {
  const leaves = [
    digestVerificationEpochComponent('beacon', bundle.beaconRecordDigest),
    digestVerificationEpochComponent('epoch_registry', bundle.epochRegistryRootDigest),
    digestVerificationEpochComponent('assignment', bundle.assignmentRootDigest),
    digestVerificationEpochComponent('ballot_commitment', bundle.ballotCommitmentRootDigest),
    digestVerificationEpochComponent('reveal', bundle.revealRootDigest),
    digestVerificationEpochComponent('core_membership', bundle.coreMembershipDigest),
    digestVerificationEpochComponent('folded_model', bundle.foldedModelDigest),
    digestVerificationEpochComponent('coordination_flags', bundle.coordinationFlagDigest),
    digestVerificationEpochComponent(
      'gate_decisions',
      civicEvidenceBatchRoot(bundle.gateDecisionRecordDigests),
    ),
    digestVerificationEpochComponent(
      'track_records',
      civicEvidenceBatchRoot(bundle.trackRecordUpdateDigests),
    ),
  ];
  const root = merkleRootOrdered(leaves);
  return civicDomainDigest('sunrey/civic/verification_epoch_root/v1', encodeString(root));
}

export function gateDecisionRecordDigests(records: readonly CivicGateDecisionRecordV1[]): readonly string[] {
  return Object.freeze(records.map((record) => digestGateDecision(record)).sort());
}

export function trackRecordUpdateDigests(updates: readonly TrackRecordUpdateV1[]): readonly string[] {
  const rows = updates.map((update) =>
    civicRecordDigest('sunrey/civic/verification_epoch_component/v1', {
      schemaVersion: 'cip.track_record_update.v1',
      epochPseudonym: update.epochPseudonym,
      correctDelta: update.correctDelta.toString(),
      totalDelta: update.totalDelta.toString(),
      brierDeltaQ32: update.brierDeltaQ32.toString(),
    }),
  );
  return Object.freeze([...rows].sort());
}

export function digestCoordinationFlags(record: CoordinationFlagRecordV1): string {
  return civicRecordDigest('sunrey/civic/collusion_cluster/v1', {
    schemaVersion: record.schemaVersion,
    epochId: record.epochId,
    flaggedPseudonyms: record.flaggedPseudonyms.map((p) => p as string),
    clusterDigest: record.clusterDigest,
  });
}

export function digestCoreMembership(pseudonyms: readonly string[]): string {
  const sorted = [...pseudonyms].sort();
  return civicRecordDigest('sunrey/civic/verification_epoch_component/v1', {
    schemaVersion: 'cip.core_membership.v1',
    members: sorted,
  });
}

export function digestFoldedModelReference(model: FoldedBridgingModelV1): string {
  return foldedBridgingModelDigest(model);
}

/** Replay helper — rebuild root from the same anchored digests. */
export const replayVerificationEpochRoot = buildVerificationEpochRoot;