import { civicRecordDigest } from '../codec/hash.ts';
import type { CipCanonicalCitationRef, CipCitationRef } from '../sources/citation.ts';
import { validateEvidenceCitationRef } from '../sources/citation.ts';
import type { CipClaimKind } from './taxonomy.ts';

export type CivicClaimProposalBodyV1 = Readonly<{
  readonly schemaVersion: 'cip.claim_proposal_body.v1';
  readonly claimId: string;
  readonly subjectId: string;
  readonly subjectKind: 'PUBLIC_AUTHORITY' | 'INSTITUTION' | 'JURISDICTION';
  readonly sourceId: string;
  readonly claimKind: CipClaimKind;
  readonly statementUtf8: string;
  readonly citations: readonly CipCitationRef[];
  readonly confidenceQ32: bigint;
  readonly modelReleaseId: string;
  readonly extractionDigest: string;
}>;

export function digestClaimProposalBody(body: CivicClaimProposalBodyV1): string {
  return civicRecordDigest('sunrey/civic/claim_proposal_body/v1', {
    schemaVersion: body.schemaVersion,
    claimId: body.claimId,
    subjectId: body.subjectId,
    subjectKind: body.subjectKind,
    sourceId: body.sourceId,
    claimKind: body.claimKind,
    statementUtf8: body.statementUtf8,
    citations: body.citations.map((citation) =>
      citation.kind === 'CANONICAL_BYTE_SPAN'
        ? {
            kind: citation.kind,
            snapshotDigest: citation.snapshotDigest,
            offset: citation.byteSpan.offset.toString(),
            length: citation.byteSpan.length.toString(),
          }
        : {
            kind: citation.kind,
            translationId: citation.translationId,
            translationDigest: citation.translationDigest,
          },
    ),
    confidenceQ32: body.confidenceQ32.toString(),
    modelReleaseId: body.modelReleaseId,
    extractionDigest: body.extractionDigest,
  });
}

export function validateProposalBody(body: CivicClaimProposalBodyV1): void {
  if (body.citations.length === 0) {
    throw new TypeError('proposal must include at least one canonical byte-span citation');
  }
  for (const citation of body.citations) {
    validateEvidenceCitationRef(citation);
  }
  if (body.confidenceQ32 < 0n) {
    throw new RangeError('confidenceQ32 must be non-negative');
  }
}

export function proposalEligibleForVerificationIntake(body: CivicClaimProposalBodyV1): boolean {
  if (body.claimKind === 'VALUE') {
    return false;
  }
  try {
    validateProposalBody(body);
    return true;
  } catch {
    return false;
  }
}