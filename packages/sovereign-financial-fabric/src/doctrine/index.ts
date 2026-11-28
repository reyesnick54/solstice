/**
 * Core architectural doctrine for Sovereign Financial Fabric 3.0 (SFF3).
 * Non-executable invariant surface — orchestrators and linters consume this.
 */

export const SFF3_DOCTRINE = Object.freeze({
  schemaVersion: 'sunrey.sff3.doctrine.v1',
  environment: 'simulation' as const,
  /** NEXUS communicates economic intent; it does not execute. */
  nexusCommunicatesIntent: true,
  /** Helios provides intelligence and optimization; it does not authorize mutations. */
  heliosOptimizesOnly: true,
  /** Compliance Kernel is the sole eligibility decider for governed financial action. */
  kernelDeterminesEligibility: true,
  /** Execution Authority is required for every consequential ledger or account mutation. */
  executionAuthorityAuthorizesMutations: true,
  /** ATLAS coordinates institutional financial state; it does not own the ledger. */
  atlasCoordinatesInstitutionalState: true,
  /** PRISM orchestrates settlement; it does not post journals directly. */
  prismOrchestratesSettlement: true,
  /** Universal Ledger owns SunRey fiat accounting. */
  universalLedgerOwnsFiatAccounting: true,
  /** SunRey Blockchain owns native monetary state. */
  blockchainOwnsNativeMonetaryState: true,
  /** External banks remain authoritative for their own liabilities. */
  externalBanksOwnExternalLiabilities: true,
  /** External evidence may inform decisions; it may never independently authorize mutation. */
  externalEvidenceNeverAuthorizesMutation: true,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayMintSunRey: false,
  mayMintMoonRey: false,
  mayActivateProduction: false,
  mayFlipLiveFlags: false,
});

export type Sff3Doctrine = typeof SFF3_DOCTRINE;