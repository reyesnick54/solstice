import type { UtcInstant } from '@solstice/domain';

import { compareUtcInstant } from '../graph/time.ts';
import type { Claim, ClaimStatus, ClaimStatusRecord } from './status.ts';

/** Read-only status as of `asOf` from append-only transition records (I6). */
export function claimStatusAsOf(claim: Claim, asOf: UtcInstant): ClaimStatus {
  let latest: ClaimStatusRecord | undefined;
  for (const record of claim.statusHistory) {
    if (compareUtcInstant(record.recordedAt, asOf) > 0) {
      continue;
    }
    if (latest === undefined || compareUtcInstant(record.recordedAt, latest.recordedAt) > 0) {
      latest = record;
    }
  }
  return latest?.status ?? claim.statusHistory[0]!.status;
}