import type { InstitutionalFinancialObservation } from './clt-types.ts';

export function freezeInstitutionalObservation(
  row: InstitutionalFinancialObservation,
): InstitutionalFinancialObservation {
  if (row.currency.length !== 3) {
    throw new Error('institutional observation currency must be ISO-4217 alpha-3');
  }
  if (row.reportedAvailableBalanceMinor > row.reportedLedgerBalanceMinor) {
    throw new Error('available balance cannot exceed ledger balance in institutional observation');
  }
  return Object.freeze({ ...row });
}