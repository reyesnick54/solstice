export const SFF3_ATLAS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-atlas',
  family: 'ATLAS' as const,
  schemaVersion: 'sunrey.sff3.atlas.v1',
  environment: 'simulation' as const,
  mayCoordinateInstitutionalState: true,
  mayVerifyProviderSnapshots: true,
  mayRequestReconciliation: true,
  mayPostJournal: false,
  mayIssueExecutionAuthority: false,
  mayOverrideKernelDecision: false,
  mayMutateExternalBankLiabilities: false,
});

export type {
  AtlasEvidenceObservationPort,
  AtlasExternalAccountSnapshot,
  AtlasHeliosInsight,
  AtlasHeliosInsightPort,
  AtlasInstitutionalBankingProviderPort,
  AtlasProviderInstructionReceipt,
  AtlasUniversalLedgerPort,
} from './ports.ts';