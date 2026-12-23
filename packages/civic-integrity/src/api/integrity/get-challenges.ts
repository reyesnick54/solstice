import type { UtcInstant } from '@solstice/domain';

import { wrapCivicIntegrityResponse } from '../envelope.ts';
import type { CivicApiResult } from '../errors.ts';
import type { CivicChallengeView } from '../types.ts';
import type { CivicIntegrityApiStore } from '../store.ts';

export function getIntegrityChallengesHandler(input: {
  readonly store: CivicIntegrityApiStore;
  readonly claimId: string;
  readonly asOfUtc: UtcInstant;
}): CivicApiResult<ReturnType<typeof wrapCivicIntegrityResponse<{ readonly items: readonly CivicChallengeView[] }>>> {
  if (input.store.dossierAsOf(input.claimId, input.asOfUtc) === null) {
    return Object.freeze({
      ok: false,
      status: 404,
      body: Object.freeze({ error: 'NOT_FOUND', message: 'claim not found as of requested instant' }),
    });
  }
  const items = input.store.challengesAsOf(input.claimId, input.asOfUtc).map((row) => row.view);
  return Object.freeze({
    ok: true,
    status: 200,
    body: wrapCivicIntegrityResponse({
      tradingProfile: input.store.tradingProfile,
      asOfUtc: input.asOfUtc,
      data: Object.freeze({ items }),
    }),
  });
}