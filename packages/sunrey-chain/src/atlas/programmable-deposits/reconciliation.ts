import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { InstitutionalDepositClaim, ReconciliationOutcome } from './types.ts';
import { pdcErr, pdcOk, type ProgrammableDepositResult } from './types.ts';

export function reconcileInstitutionalClaims(input: {
  readonly institutionId: string;
  readonly currency: string;
  readonly asOfUtc: UtcInstant;
  readonly authoritativeOutstandingMinorUnits: bigint;
  readonly claims: readonly InstitutionalDepositClaim[];
  readonly correlationId: string;
}): ProgrammableDepositResult<ReconciliationOutcome> {
  const active = input.claims.filter(
    (row) =>
      row.issuingInstitutionId === input.institutionId &&
      row.currency === input.currency &&
      (row.lifecycleStatus === 'ISSUED' ||
        row.lifecycleStatus === 'TRANSFERRED' ||
        row.lifecycleStatus === 'TRANSFER_PENDING' ||
        row.lifecycleStatus === 'REDEMPTION_PENDING' ||
        row.lifecycleStatus === 'REDEMPTION_REQUESTED'),
  );
  const claimLedgerOutstanding = active.reduce((acc, row) => acc + row.outstandingAmountMinorUnits, 0n);
  const mismatch = authoritativeOutstandingMinorUnitsDelta(claimLedgerOutstanding, input.authoritativeOutstandingMinorUnits);
  const matched = mismatch === 0n;
  const outcome: ReconciliationOutcome = Object.freeze({
    institutionId: input.institutionId,
    asOfUtc: input.asOfUtc,
    authoritativeOutstandingMinorUnits: input.authoritativeOutstandingMinorUnits,
    claimLedgerOutstandingMinorUnits: claimLedgerOutstanding,
    matched,
    mismatchMinorUnits: mismatch,
    claimCount: active.length,
  });
  if (!matched) {
    return pdcErr(
      'PDC_RECONCILIATION_MISMATCH',
      `outstanding claims ${claimLedgerOutstanding} != authoritative ${input.authoritativeOutstandingMinorUnits}`,
      input.correlationId,
    );
  }
  return pdcOk(outcome, input.correlationId);
}

function authoritativeOutstandingMinorUnitsDelta(ledger: bigint, authoritative: bigint): bigint {
  return ledger > authoritative ? ledger - authoritative : authoritative - ledger;
}