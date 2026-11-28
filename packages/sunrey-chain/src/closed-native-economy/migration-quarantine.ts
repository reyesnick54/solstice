/**
 * Quarantine legacy unsupported asset records without deleting customer data.
 */

export const LEGACY_UNSUPPORTED_ASSET_STATUSES = ['QUARANTINED', 'MIGRATION_PENDING', 'READ_ONLY_LEGACY'] as const;
export type LegacyUnsupportedAssetStatus = (typeof LEGACY_UNSUPPORTED_ASSET_STATUSES)[number];

export type LegacyUnsupportedAssetRecord = {
  readonly recordId: string;
  readonly customerId: string;
  readonly declaredSymbol: string;
  readonly declaredNetwork: string;
  readonly priorBalanceScaled: string;
  readonly status: LegacyUnsupportedAssetStatus;
  readonly customerRecordRetained: true;
  readonly inventedBalance: false;
  readonly quarantinedAtUtc: string;
  readonly notes: string;
};

export function quarantineLegacyUnsupportedAsset(input: {
  readonly recordId: string;
  readonly customerId: string;
  readonly declaredSymbol: string;
  readonly declaredNetwork: string;
  readonly priorBalanceScaled: string;
  readonly nowUtc: string;
}): LegacyUnsupportedAssetRecord {
  return Object.freeze({
    recordId: input.recordId,
    customerId: input.customerId,
    declaredSymbol: input.declaredSymbol,
    declaredNetwork: input.declaredNetwork,
    priorBalanceScaled: input.priorBalanceScaled,
    status: 'QUARANTINED',
    customerRecordRetained: true,
    inventedBalance: false,
    quarantinedAtUtc: input.nowUtc,
    notes: 'SFF3-003 quarantine: unsupported external crypto; balance not credited as native wallet.',
  });
}

export function assertNoSilentCustomerRemoval(records: readonly LegacyUnsupportedAssetRecord[]): void {
  for (const row of records) {
    if (row.customerRecordRetained !== true) {
      throw new Error(`customer record must be retained: ${row.recordId}`);
    }
    if (row.inventedBalance) {
      throw new Error(`quarantine must not invent balances: ${row.recordId}`);
    }
  }
}