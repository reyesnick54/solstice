/**
 * Verification epoch root (P6.8): one Merkle root over every input and output of an epoch, anchored
 * through the existing EvidenceAnchor family with schema sunrey.civic_integrity.verification_epoch_root.v1.
 * Leaves are fixed in order; list-valued components are folded into their own sorted Merkle roots.
 * Replaying from the anchored digests rebuilds the root byte for byte.
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { digestGateDecision, type CivicGateDecisionRecordV1 } from '../codec/records.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import { compareCodeUnits } from './fixed.ts';

export const VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA = 'sunrey.civic_integrity.verification_epoch_root.v1' as const;
export const VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA_V2 = 'sunrey.civic_integrity.verification_epoch_root.v2' as const;

export type VerificationEpochRootInputs = Readonly<{
  readonly epochId: string;
  readonly beaconDigest: string;
  readonly epochRegistryRootDigest: string;
  readonly assignmentRootDigest: string;
  readonly ballotCommitmentRootDigest: string;
  readonly revealRootDigest: string;
  readonly coreMembershipDigest: string;
  readonly coreModelDigest: string;
  readonly foldedModelDigest: string;
  readonly collusionRecordDigest: string;
  readonly gateDecisionRecordDigests: readonly string[];
  readonly trackRecordUpdateDigests: readonly string[];
}>;

/** Component order is part of the format; never reorder. */
export const VERIFICATION_EPOCH_ROOT_COMPONENTS = Object.freeze([
  'beacon',
  'epoch_registry',
  'assignment',
  'ballot_commitment',
  'reveal',
  'core_membership',
  'core_model',
  'folded_model',
  'collusion',
  'gate_decisions',
  'track_records',
] as const);

function componentLeaf(label: string, digest: string): string {
  return civicDomainDigest(
    'sunrey/civic/verification_epoch_component/v1',
    Buffer.concat([encodeString(label), encodeString(digest)]),
  );
}

function sortedRoot(digests: readonly string[]): string {
  return civicEvidenceBatchRoot([...digests].sort(compareCodeUnits));
}

/** Ordered component leaves (exposed so auditors can check each one). */
export function verificationEpochRootLeaves(inputs: VerificationEpochRootInputs): readonly string[] {
  const values: Record<(typeof VERIFICATION_EPOCH_ROOT_COMPONENTS)[number], string> = {
    beacon: inputs.beaconDigest,
    epoch_registry: inputs.epochRegistryRootDigest,
    assignment: inputs.assignmentRootDigest,
    ballot_commitment: inputs.ballotCommitmentRootDigest,
    reveal: inputs.revealRootDigest,
    core_membership: inputs.coreMembershipDigest,
    core_model: inputs.coreModelDigest,
    folded_model: inputs.foldedModelDigest,
    collusion: inputs.collusionRecordDigest,
    gate_decisions: sortedRoot(inputs.gateDecisionRecordDigests),
    track_records: sortedRoot(inputs.trackRecordUpdateDigests),
  };
  return Object.freeze(VERIFICATION_EPOCH_ROOT_COMPONENTS.map((label) => componentLeaf(label, values[label])));
}

/** Ordered binary Merkle fold of the component leaves, then bound to the epoch id. */
export function buildVerificationEpochRoot(inputs: VerificationEpochRootInputs): string {
  let level = [...verificationEpochRootLeaves(inputs)];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(
        civicDomainDigest(
          'sunrey/civic/verification_epoch_merkle_internal/v1',
          Buffer.concat([encodeString(level[i]!), encodeString(level[i + 1]!)]),
        ),
      );
    }
    level = next;
  }
  return civicDomainDigest(
    'sunrey/civic/verification_epoch_root/v1',
    Buffer.concat([encodeString(inputs.epochId), encodeString(level[0]!)]),
  );
}

/** Rebuild from anchored digests; identical by construction, kept as the named audit entry point. */
export const replayVerificationEpochRoot = buildVerificationEpochRoot;

export type VerificationEpochRootInputsV2 = VerificationEpochRootInputs &
  Readonly<{
    readonly rollingWindowDigest: string;
  }>;

/** v2 adds the rolling-window digest; v1 component order is unchanged. */
export const VERIFICATION_EPOCH_ROOT_COMPONENTS_V2 = Object.freeze([
  ...VERIFICATION_EPOCH_ROOT_COMPONENTS,
  'rolling_window',
] as const);

export function verificationEpochRootLeavesV2(inputs: VerificationEpochRootInputsV2): readonly string[] {
  const v1 = verificationEpochRootLeaves(inputs);
  return Object.freeze([...v1, componentLeaf('rolling_window', inputs.rollingWindowDigest)]);
}

export function buildVerificationEpochRootV2(inputs: VerificationEpochRootInputsV2): string {
  let level = [...verificationEpochRootLeavesV2(inputs)];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(
        civicDomainDigest(
          'sunrey/civic/verification_epoch_merkle_internal/v1',
          Buffer.concat([encodeString(level[i]!), encodeString(level[i + 1]!)]),
        ),
      );
    }
    level = next;
  }
  return civicDomainDigest(
    'sunrey/civic/verification_epoch_root/v2',
    Buffer.concat([encodeString(inputs.epochId), encodeString(level[0]!)]),
  );
}

export const replayVerificationEpochRootV2 = buildVerificationEpochRootV2;

export function verificationEpochAnchorPayloadV2(epochId: string, root: string): Readonly<{
  readonly vaultRecordHash: string;
  readonly schemaId: typeof VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA_V2;
  readonly purpose: string;
}> {
  return Object.freeze({
    vaultRecordHash: root,
    schemaId: VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA_V2,
    purpose: `cip.verification.epoch_root:${epochId}`,
  });
}

export function gateDecisionRecordDigests(records: readonly CivicGateDecisionRecordV1[]): readonly string[] {
  return Object.freeze(records.map((record) => digestGateDecision(record)).sort(compareCodeUnits));
}

/** Payload for the EvidenceAnchor transaction (vault_record_hash, schema_id, purpose). */
export function verificationEpochAnchorPayload(epochId: string, root: string): Readonly<{
  readonly vaultRecordHash: string;
  readonly schemaId: typeof VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA;
  readonly purpose: string;
}> {
  return Object.freeze({
    vaultRecordHash: root,
    schemaId: VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA,
    purpose: `cip.verification.epoch_root:${epochId}`,
  });
}
