/**
 * P9.4 — institutional right of reply API handler (transport-free).
 */

import type { UtcInstant } from '@solstice/domain';

import { fileInstitutionalRebuttal } from '../claim-engine/rebuttal.ts';
import type { InstitutionalAuthPort } from '../claim-engine/ports.ts';
import type { CivicClaimDossier } from '../claim-engine/claim-context.ts';
import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import {
  civicWave9Failure,
  civicWave9Success,
  type CivicWave9Envelope,
  type CivicWave9ErrorEnvelope,
} from './wave9-civic-response-envelope.ts';

export type FileRightOfReplyRequest = Readonly<{
  readonly rebuttalId: string;
  readonly dossier: CivicClaimDossier;
  readonly subjectId: string;
  readonly statementUtf8Base64: string;
  readonly citations: readonly CipCanonicalCitationRef[];
  readonly authProof: Readonly<{
    readonly subjectId: string;
    readonly channelId: string;
    readonly authenticatedAt: UtcInstant;
  }>;
}>;

export type RightOfReplyHandlerResult =
  | { readonly kind: 'ok'; readonly envelope: CivicWave9Envelope<{ readonly claimId: string; readonly rebuttalId: string }> }
  | { readonly kind: 'err'; readonly envelope: CivicWave9ErrorEnvelope; readonly httpStatus: number };

export function handleFileInstitutionalRightOfReply(input: {
  readonly body: FileRightOfReplyRequest;
  readonly auth: InstitutionalAuthPort;
  readonly nowUtc: UtcInstant;
}): RightOfReplyHandlerResult {
  const statementUtf8 = Buffer.from(input.body.statementUtf8Base64, 'base64');
  const filed = fileInstitutionalRebuttal({
    rebuttalId: input.body.rebuttalId,
    dossier: input.body.dossier,
    subjectId: input.body.subjectId,
    statementUtf8,
    citations: input.body.citations,
    filedAtUtc: input.nowUtc,
    auth: input.auth,
    authProof: input.body.authProof,
  });
  if (!filed.ok) {
    return {
      kind: 'err',
      httpStatus: 403,
      envelope: civicWave9Failure({
        code: filed.error.code,
        message: filed.error.message,
        category: 'POLICY',
        retryable: false,
        generatedAtUtc: input.nowUtc,
      }),
    };
  }
  return {
    kind: 'ok',
    envelope: civicWave9Success({
      generatedAtUtc: input.nowUtc,
      result: Object.freeze({
        claimId: filed.value.claim.claimId as string,
        rebuttalId: input.body.rebuttalId,
      }),
    }),
  };
}