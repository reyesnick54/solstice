import type { UtcInstant } from '../../../../domain/src/time.ts';

import type { CompensatingCorrectionRequest, CompensatingCorrectionResult } from './types.ts';

/**
 * Controlled correction — compensating journals only via authorized ledger port.
 * Never edits historical balances or deletes postings.
 */
export type UniversalLedgerCorrectionPort = {
  readonly postCompensatingJournal: (input: CompensatingCorrectionRequest) => Promise<CompensatingCorrectionResult>;
};

export async function executeAuthorizedCompensatingCorrection(
  port: UniversalLedgerCorrectionPort,
  request: CompensatingCorrectionRequest,
): Promise<CompensatingCorrectionResult> {
  if (!request.executionAuthorityRef) {
    throw new Error('compensating_correction_requires_execution_authority');
  }
  return port.postCompensatingJournal(request);
}

export type CorrectionAudit = {
  readonly correctionId: string;
  readonly discrepancyId: string;
  readonly journalRef: string;
  readonly postedAt: UtcInstant;
  readonly narrative: string;
};