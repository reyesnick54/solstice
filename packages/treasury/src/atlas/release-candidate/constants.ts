export const ATLAS_RC_SCHEMA_VERSION = 'sunrey.atlas.release-candidate.v1' as const;
export const ATLAS_RC_CAPABILITY_ID = 'sunrey-atlas-institutional-release-candidate' as const;

export type SettlementLifecycleRecord = {
  readonly settlementId: string;
  readonly institutionId: string;
  readonly status: 'PROPOSED' | 'RESERVED' | 'EXECUTING' | 'FINALIZED' | 'FAILED';
  readonly sourceCurrency: string;
  readonly targetCurrency: string;
  readonly amountMinorUnits: bigint;
  readonly certificateDigest: string | null;
  readonly evidenceVaultRef: string | null;
  readonly updatedAt: string;
};