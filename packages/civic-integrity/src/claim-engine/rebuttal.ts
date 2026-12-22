import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { digestRebuttalAnchor, type CivicRebuttalAnchorRecordV1 } from '../codec/records.ts';
import { CIVIC_LEGAL_REVIEW_STATE } from '../events/common.ts';
import { validateEvidenceCitationRef } from '../sources/citation.ts';
import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import type { Claim } from '../status/status.ts';
import type { CivicClaimContext, CivicClaimDossier, CivicRebuttalRecord } from './claim-context.ts';
import type { DueProcessRefusal } from './propose-intake.ts';
import type { InstitutionalAuthPort } from './ports.ts';
import { digestRebuttalBody } from './rebuttal-body.ts';
import { transitionClaimToChallenged } from './transition-to-challenged.ts';

export type CivicRebuttalDraftV1 = Readonly<{
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectKind: CivicRebuttalAnchorRecordV1['subjectKind'];
  readonly subjectId: string;
  readonly bodyUtf8: string;
  readonly filedAtUtc: string;
}>;

export function sealRebuttalAnchor(draft: CivicRebuttalDraftV1): {
  readonly record: CivicRebuttalAnchorRecordV1;
  readonly digest: string;
} {
  const bodyDigest = civicRecordDigest('sunrey/civic/extracted_text/v1', {
    textUtf8: draft.bodyUtf8,
    sourceLabel: 'INSTITUTIONAL_RIGHT_OF_REPLY',
  });
  const record: CivicRebuttalAnchorRecordV1 = Object.freeze({
    schemaVersion: 'cip.rebuttal_anchor.v1',
    rebuttalId: draft.rebuttalId,
    claimId: draft.claimId,
    subjectKind: draft.subjectKind,
    subjectId: draft.subjectId,
    bodyDigest,
    filedAtUtc: draft.filedAtUtc,
  });
  return Object.freeze({ record, digest: digestRebuttalAnchor(record) });
}

export type FileRebuttalInput = Readonly<{
  readonly rebuttalId: string;
  readonly dossier: CivicClaimDossier;
  readonly subjectId: string;
  readonly statementUtf8: Uint8Array;
  readonly citations: readonly CipCanonicalCitationRef[];
  readonly filedAtUtc: UtcInstant;
  readonly auth: InstitutionalAuthPort;
  readonly authProof: Parameters<InstitutionalAuthPort['verifyInstitutionalChannel']>[0];
}>;

export type RebuttalFiledEventPayload = Readonly<{
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectKind: CivicClaimContext['subjectKind'];
  readonly subjectId: string;
  readonly rebuttalAnchorDigest: string;
  readonly filedAtUtc: UtcInstant;
  readonly legalReviewState: typeof CIVIC_LEGAL_REVIEW_STATE;
}>;

export function fileInstitutionalRebuttal(
  input: FileRebuttalInput,
): Result<
  {
    readonly dossier: CivicClaimDossier;
    readonly claim: Claim;
    readonly event: RebuttalFiledEventPayload;
  },
  DueProcessRefusal
> {
  if (input.subjectId !== input.dossier.context.subjectId) {
    return err({
      code: 'SUBJECT_MISMATCH',
      message: 'rebuttal subject does not match claim subject',
    });
  }
  if (!input.auth.verifyInstitutionalChannel(input.authProof)) {
    return err({
      code: 'UNAUTHENTICATED_SUBJECT',
      message: 'institutional channel authentication required for rebuttal',
    });
  }
  if (input.citations.length === 0) {
    return err({ code: 'MISSING_CITATIONS', message: 'rebuttal requires cited evidence byte spans' });
  }
  const citations: CipCanonicalCitationRef[] = [];
  for (const citation of input.citations) {
    citations.push(validateEvidenceCitationRef(citation));
  }
  const claimIdValue = input.dossier.context.claim.claimId;
  const bodyDigest = digestRebuttalBody(claimIdValue as string, input.statementUtf8, citations);
  const anchor: CivicRebuttalAnchorRecordV1 = {
    schemaVersion: 'cip.rebuttal_anchor.v1',
    rebuttalId: input.rebuttalId,
    claimId: claimIdValue as string,
    subjectKind: input.dossier.context.subjectKind,
    subjectId: input.subjectId,
    bodyDigest,
    filedAtUtc: input.filedAtUtc as string,
  };
  const rebuttalAnchorDigest = digestRebuttalAnchor(anchor);
  const rebuttal: CivicRebuttalRecord = Object.freeze({
    rebuttalId: input.rebuttalId,
    claimId: claimIdValue as string,
    subjectKind: input.dossier.context.subjectKind,
    subjectId: input.subjectId,
    rebuttalAnchorDigest,
    citations: Object.freeze([...citations]),
    filedAtUtc: input.filedAtUtc,
  });
  const challenged = transitionClaimToChallenged(input.dossier.context.claim, input.filedAtUtc);
  if (!challenged.ok) {
    return err({ code: 'ILLEGAL_STATUS', message: challenged.error.message });
  }
  const dossier: CivicClaimDossier = Object.freeze({
    context: Object.freeze({
      ...input.dossier.context,
      claim: challenged.value,
    }),
    rebuttals: Object.freeze([...input.dossier.rebuttals, rebuttal]),
    thirdPartyChallenges: input.dossier.thirdPartyChallenges,
  });
  const event: RebuttalFiledEventPayload = Object.freeze({
    rebuttalId: input.rebuttalId,
    claimId: claimIdValue as string,
    subjectKind: input.dossier.context.subjectKind,
    subjectId: input.subjectId,
    rebuttalAnchorDigest,
    filedAtUtc: input.filedAtUtc,
    legalReviewState: CIVIC_LEGAL_REVIEW_STATE,
  });
  return ok(Object.freeze({ dossier, claim: challenged.value, event }));
}