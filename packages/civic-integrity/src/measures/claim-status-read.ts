import type { UtcInstant } from '@solstice/domain';

import { compareUtcInstant } from '../graph/time.ts';
import type { Claim, ClaimStatus } from '../status/status.ts';

/** Read-only: latest claim status recorded at or before `asOf`. */
export function claimStatusAsOf(claim: Claim, asOf: UtcInstant): ClaimStatus {
  let status: ClaimStatus = claim.statusHistory[0]!.status;
  for (const record of claim.statusHistory) {
    if (compareUtcInstant(record.recordedAt, asOf) <= 0) {
      status = record.status;
    } else {
      break;
    }
  }
  return status;
}