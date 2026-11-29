/**
 * User-facing financial status definitions (SFF3-054 requirement 13).
 */

export const USER_FACING_FINANCIAL_STATUSES = Object.freeze([
  'INDICATIVE_QUOTATION',
  'EXECUTABLE_QUOTATION',
  'PENDING_FUNDING',
  'AVAILABLE_BALANCE',
  'RESERVED_BALANCE',
  'PENDING_SETTLEMENT',
  'PARTIALLY_SETTLED',
  'COMPLETED_SETTLEMENT',
  'RECONCILIATION_PENDING',
  'DISPUTED_TRANSACTION',
  'REFUNDED_TRANSACTION',
  'RESTRICTED_CAPABILITY',
] as const);

export type UserFacingFinancialStatus = (typeof USER_FACING_FINANCIAL_STATUSES)[number];

export type FinancialStatusDefinition = {
  readonly status: UserFacingFinancialStatus;
  readonly authoritative: boolean;
  readonly userActionable: boolean;
  readonly description: string;
};

export const FINANCIAL_STATUS_DEFINITIONS: readonly FinancialStatusDefinition[] = Object.freeze(
  USER_FACING_FINANCIAL_STATUSES.map((status) =>
    Object.freeze({
      status,
      authoritative: status !== 'INDICATIVE_QUOTATION',
      userActionable: [
        'EXECUTABLE_QUOTATION',
        'PENDING_FUNDING',
        'DISPUTED_TRANSACTION',
        'RESTRICTED_CAPABILITY',
      ].includes(status),
      description: descriptionFor(status),
    }),
  ),
);

function descriptionFor(status: UserFacingFinancialStatus): string {
  switch (status) {
    case 'INDICATIVE_QUOTATION':
      return 'Non-binding estimate; not executable until promoted by the server.';
    case 'EXECUTABLE_QUOTATION':
      return 'Binding terms within quote expiry; requires explicit user approval.';
    case 'PENDING_FUNDING':
      return 'Funding instructions issued; balance not yet available.';
    case 'AVAILABLE_BALANCE':
      return 'Spendable per canonical ledger and custody owners.';
    case 'RESERVED_BALANCE':
      return 'Held for an in-flight instruction or settlement capsule.';
    case 'PENDING_SETTLEMENT':
      return 'Execution authorized; settlement not yet final.';
    case 'PARTIALLY_SETTLED':
      return 'Some legs settled; remainder still in flight.';
    case 'COMPLETED_SETTLEMENT':
      return 'Settlement reached canonical finality for the instructed scope.';
    case 'RECONCILIATION_PENDING':
      return 'Operations reconciliation not yet complete.';
    case 'DISPUTED_TRANSACTION':
      return 'Dispute or challenge open; funds may be restricted.';
    case 'REFUNDED_TRANSACTION':
      return 'Refund or reversal recorded through compensating entries.';
    case 'RESTRICTED_CAPABILITY':
      return 'Capability disabled by policy, eligibility, or jurisdiction.';
    default:
      return status;
  }
}