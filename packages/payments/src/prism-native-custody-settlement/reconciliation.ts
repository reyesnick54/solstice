import type { AuthorityMapSnapshot } from './authority-map.ts';
import { detectDoubleCountViolations, assertCustomerAssetsSegregated } from './authority-map.ts';
import type { ReconciliationStatus } from './constants.ts';

export type CustodyReconciliationInput = {
  readonly snapshot: AuthorityMapSnapshot;
  readonly customerLiabilities: bigint;
  readonly custodyControlledAssets: bigint;
  readonly pendingOutbound: bigint;
  readonly treasuryInventory: bigint;
  readonly marketMakerInventory: bigint;
};

export type CustodyReconciliationReport = {
  readonly matched: boolean;
  readonly status: ReconciliationStatus;
  readonly customerLiabilities: bigint;
  readonly custodyAssetsNetOfPending: bigint;
  readonly segregationOk: boolean;
  readonly doubleCountViolations: number;
};

export function reconcileCustodyNativeAssets(input: CustodyReconciliationInput): CustodyReconciliationReport {
  const violations = detectDoubleCountViolations(input.snapshot);
  const segregationOk = assertCustomerAssetsSegregated(input.snapshot);
  const netCustody = input.custodyControlledAssets - input.pendingOutbound;
  const liabilitiesCoverable =
    netCustody >= input.customerLiabilities &&
    input.treasuryInventory + input.marketMakerInventory <= netCustody - input.customerLiabilities;
  let status: ReconciliationStatus = 'MATCHED';
  if (violations.length > 0 || !segregationOk) {
    status = 'SEGREGATION_BREACH';
  } else if (input.pendingOutbound > 0n && netCustody < input.customerLiabilities) {
    status = 'PENDING_TX';
  } else if (!liabilitiesCoverable) {
    status = 'SHORTFALL';
  }
  return Object.freeze({
    matched: status === 'MATCHED',
    status,
    customerLiabilities: input.customerLiabilities,
    custodyAssetsNetOfPending: netCustody,
    segregationOk,
    doubleCountViolations: violations.length,
  });
}