import { createHash } from 'node:crypto';

import { commitCanonical } from '@solstice/sunrey-chain';
import { domainPayload, encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { assertCivicHashDomain, type CivicHashDomain } from './domains.ts';

export function civicDomainDigest(domain: CivicHashDomain, canonicalPayload: Uint8Array): string {
  assertCivicHashDomain(domain);
  return createHash('sha256').update(domainPayload(domain, canonicalPayload)).digest('hex');
}

export function civicRecordDigest(domain: CivicHashDomain, record: Record<string, unknown>): string {
  const jsonBytes = Buffer.from(commitCanonical(record), 'utf8');
  return civicDomainDigest(domain, jsonBytes);
}

export function encodeSourceVersionChain(input: {
  readonly prevHeadDigest: string;
  readonly sourceId: string;
  readonly sequence: bigint;
  readonly snapshotDigest: string;
  readonly fetchedAtUtc: string;
  readonly fetcherId: string;
}): Buffer {
  return Buffer.concat([
    encodeString(input.prevHeadDigest),
    encodeString(input.sourceId),
    encodeU64(input.sequence),
    encodeString(input.snapshotDigest),
    encodeString(input.fetchedAtUtc),
    encodeString(input.fetcherId),
  ]);
}

export function sourceVersionHeadDigest(input: {
  readonly prevHeadDigest: string;
  readonly sourceId: string;
  readonly sequence: bigint;
  readonly snapshotDigest: string;
  readonly fetchedAtUtc: string;
  readonly fetcherId: string;
}): string {
  const payload = encodeSourceVersionChain(input);
  return civicDomainDigest('sunrey/civic/source_version/v1', payload);
}

export function ballotCommitmentDigest(input: {
  readonly claimId: string;
  readonly nullifier: string;
  readonly ratingMinorUnits: string;
  readonly confidencePpm: string;
  readonly salt: string;
}): string {
  const payload = Buffer.concat([
    encodeString(input.claimId),
    encodeString(input.nullifier),
    encodeString(input.ratingMinorUnits),
    encodeString(input.confidencePpm),
    encodeString(input.salt),
  ]);
  return civicDomainDigest('sunrey/civic/ballot_commitment/v1', payload);
}

export function evidenceBatchLeafDigest(input: {
  readonly batchId: string;
  readonly leafIndex: bigint;
  readonly evidenceDigest: string;
}): string {
  const payload = Buffer.concat([
    encodeString(input.batchId),
    encodeU64(input.leafIndex),
    encodeString(input.evidenceDigest),
  ]);
  return civicDomainDigest('sunrey/civic/evidence_batch_leaf/v1', payload);
}

export function verificationEpochRootHeaderDigest(input: {
  readonly epochId: string;
  readonly epochSequence: bigint;
  readonly claimsRootDigest: string;
  readonly ballotsRootDigest: string;
  readonly settledAtUtc: string;
}): string {
  const payload = Buffer.concat([
    encodeString(input.epochId),
    encodeU64(input.epochSequence),
    encodeString(input.claimsRootDigest),
    encodeString(input.ballotsRootDigest),
    encodeString(input.settledAtUtc),
  ]);
  return civicDomainDigest('sunrey/civic/verification_epoch_root/v1', payload);
}

export function settlementRootHeaderDigest(input: {
  readonly settlementId: string;
  readonly epochId: string;
  readonly emissionRootDigest: string;
  readonly distributionRootDigest: string;
  readonly recordedAtUtc: string;
}): string {
  const payload = Buffer.concat([
    encodeString(input.settlementId),
    encodeString(input.epochId),
    encodeString(input.emissionRootDigest),
    encodeString(input.distributionRootDigest),
    encodeString(input.recordedAtUtc),
  ]);
  return civicDomainDigest('sunrey/civic/settlement_root/v1', payload);
}