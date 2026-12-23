import type { UtcInstant } from '@solstice/domain';

import { gateVisibleClaimStatus, intakeClaimStatus } from '../claim-views.ts';
import { wrapCivicIntegrityResponse } from '../envelope.ts';
import type { CivicApiResult } from '../errors.ts';
import type { CivicClaimApiView } from '../types.ts';
import type { CivicIntegrityApiStore } from '../store.ts';

export function getIntegrityClaimHandler(input: {
  readonly store: CivicIntegrityApiStore;
  readonly claimId: string;
  readonly asOfUtc: UtcInstant;
}): CivicApiResult<ReturnType<typeof wrapCivicIntegrityResponse<CivicClaimApiView>>> {
  const dossier = input.store.dossierAsOf(input.claimId, input.asOfUtc);
  if (dossier === null) {
    return Object.freeze({
      ok: false,
      status: 404,
      body: Object.freeze({ error: 'NOT_FOUND', message: 'claim not found as of requested instant' }),
    });
  }
  const claim = dossier.context.claim;
  const anchored =
    input.store.anchoredRecordAsOf(input.claimId, input.asOfUtc) ??
    Object.freeze({
      graphDigest: '',
      evidenceBatchRoot: null,
      merkleLeafCount: 0,
    });
  const data: CivicClaimApiView = Object.freeze({
    claimId: claim.claimId as string,
    subjectId: dossier.context.subjectId,
    subjectKind: dossier.context.subjectKind,
    gateStatus: gateVisibleClaimStatus(claim),
    intakeStatus: intakeClaimStatus(claim),
    anchoredRecord: anchored,
    statusHistory: Object.freeze(
      claim.statusHistory.map((row) =>
        Object.freeze({
          status: row.status,
          recordedAt: row.recordedAt as string,
          gateDecisionRef: row.gateDecisionRef,
        }),
      ),
    ),
  });
  return Object.freeze({
    ok: true,
    status: 200,
    body: wrapCivicIntegrityResponse({
      tradingProfile: input.store.tradingProfile,
      asOfUtc: input.asOfUtc,
      data,
    }),
  });
}