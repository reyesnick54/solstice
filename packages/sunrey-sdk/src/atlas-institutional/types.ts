export type AtlasInstitutionCapabilitiesResponse = {
  readonly institutionId: string;
  readonly productionActive: false;
  readonly liveConnectivityEnabled: false;
  readonly capabilities: readonly string[];
  readonly adapterHealth: string;
};

export type AtlasBalanceResponse = {
  readonly institutionId: string;
  readonly accountId: string;
  readonly currency: string;
  readonly asOfUtc: string;
  readonly ledgerBalanceMinorUnits: string;
  readonly availableBalanceMinorUnits: string;
  readonly holdsMinorUnits: string;
};

export type AtlasSettlementRecord = {
  readonly settlementId: string;
  readonly institutionId: string;
  readonly status: string;
  readonly sourceCurrency: string;
  readonly targetCurrency: string;
  readonly amountMinorUnits: string;
  readonly certificateDigest: string | null;
  readonly evidenceVaultRef: string | null;
  readonly updatedAt: string;
};

export type AtlasOperationalMetricsResponse = {
  readonly institutionId: string;
  readonly settlementVolumeMinorUnits: string;
  readonly settlementCount: number;
  readonly settlementLatencyMsP50: number;
  readonly settlementLatencyMsP95: number;
  readonly reconciliationSuccessRate: number;
  readonly unresolvedFinancialDiscrepancies: number;
  readonly providerAvailabilityRate: number;
  readonly rejectedAgentInstructions: number;
  readonly liquidityExposureMinorUnits: string;
  readonly financialStateFreshnessMsP95: number;
  readonly certificatesIssued: number;
  readonly certificateVerificationMsP95: number;
};