/**
 * Custodian-quorum decryption (P10.6) — sole production path that recovers TestimonyPlaintext.
 */

import { securityErr, securityOk, type SecurityResult } from '@solstice/security';

import type { TestimonyPartnerEnvelopeV1 } from '../envelope.ts';
import { openTestimonyPlaintextAtPartner } from '../envelope.ts';
import { testimonyPlaintext, type TestimonyPlaintext } from '../plaintext.ts';
import { testimonyShareCommitmentDigest } from '../share-commitment.ts';
import { TESTIMONY_SHARE_THRESHOLD } from '../constants.ts';
import { combineTestimonySharesForVerification, type TestimonyCustodianShare } from '../shares.ts';

export type TestimonyShareWithCommitmentV1 = Readonly<{
  readonly share: TestimonyCustodianShare;
  readonly commitmentDigest: string;
}>;

export type QuorumDecryptRejectCode =
  | 'INSUFFICIENT_SHARES'
  | 'BAD_SHARE'
  | 'OPEN_FAILED';

export type QuorumDecryptOutcome =
  | Readonly<{ readonly ok: true; readonly plaintext: TestimonyPlaintext; readonly dataKey: Uint8Array }>
  | Readonly<{ readonly ok: false; readonly code: QuorumDecryptRejectCode; readonly message: string }>;

function reject(code: QuorumDecryptRejectCode, message: string): QuorumDecryptOutcome {
  return Object.freeze({ ok: false as const, code, message });
}

export function verifyTestimonyShareCommitments(input: Readonly<{
  readonly testimonyId: string;
  readonly custodianSetId: string;
  readonly setVersion: number;
  readonly shares: readonly TestimonyShareWithCommitmentV1[];
}>): readonly TestimonyCustodianShare[] {
  const honest: TestimonyCustodianShare[] = [];
  for (const row of input.shares) {
    const expected = testimonyShareCommitmentDigest({
      testimonyId: input.testimonyId,
      custodianSetId: input.custodianSetId,
      setVersion: input.setVersion,
      custodianId: row.share.custodianId,
      shareIndex: row.share.shareIndex,
      shareBytes: row.share.shareBytes,
    });
    if (expected === row.commitmentDigest) {
      honest.push(row.share);
    }
  }
  return Object.freeze(honest);
}

export function recoverTestimonyDataKeyFromShares(
  shares: readonly TestimonyCustodianShare[],
): SecurityResult<Uint8Array> {
  if (shares.length < TESTIMONY_SHARE_THRESHOLD) {
    return securityErr('POLICY_REJECTED', 'insufficient honest shares');
  }
  try {
    return securityOk(combineTestimonySharesForVerification({ shares }));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'share combine failed';
    return securityErr('POLICY_REJECTED', message);
  }
}

export function quorumDecryptTestimonyEnvelope(input: Readonly<{
  readonly envelope: TestimonyPartnerEnvelopeV1;
  readonly shares: readonly TestimonyShareWithCommitmentV1[];
  readonly commitmentKey: Uint8Array;
}>): QuorumDecryptOutcome {
  const honest = verifyTestimonyShareCommitments({
    testimonyId: input.envelope.testimonyId,
    custodianSetId: input.envelope.custodianSetId,
    setVersion: input.envelope.custodianSetVersion,
    shares: input.shares,
  });
  if (honest.length < TESTIMONY_SHARE_THRESHOLD) {
    return reject('BAD_SHARE', 'fewer than threshold honest share commitments');
  }
  const dataKeyResult = recoverTestimonyDataKeyFromShares(honest);
  if (!dataKeyResult.ok) {
    return reject('INSUFFICIENT_SHARES', dataKeyResult.error.message);
  }
  const opened = openTestimonyPlaintextAtPartner(
    input.envelope,
    dataKeyResult.value,
    input.commitmentKey,
  );
  if (!opened.ok) {
    return reject('OPEN_FAILED', opened.error.message);
  }
  return Object.freeze({
    ok: true as const,
    plaintext: opened.value,
    dataKey: dataKeyResult.value,
  });
}

/** Aggregation runtime attaches plaintext brand without exposing bytes on operator paths. */
export function wrapTestimonyPlaintextForAggregation(bytes: Uint8Array): TestimonyPlaintext {
  return testimonyPlaintext(bytes);
}