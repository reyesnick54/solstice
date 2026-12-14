/**
 * ReyBeam — offline messaging and transfer-proposal contracts (Wave 0).
 * Does not move money, open accounts, post journals, or open network transports.
 */

export * from './object/index.ts';
export * from './wire/index.ts';
export {
  RECEIPT_SCOPES,
  RECEIPT_ISSUER_KINDS,
  FINANCIAL_RECEIPT_SCOPES,
  TRANSPORT_RECEIPT_SCOPES,
  authorizedIssuerKindsForScope,
  financialScopeRank,
  isFinancialReceiptScope,
  isIssuerAuthorizedForScope,
  isReceiptIssuerKind,
  isReceiptScope,
  strongestFinancialScope,
  type ReceiptIssuerKind,
  type ReceiptScope,
} from './receipt/scope.ts';
export {
  FINANCIAL_DOWNGRADE_OUTCOMES,
  TIME_QUALITIES,
  asUtcInstant,
  emptyScopedReceiptAggregate,
  ingestScopedReceipt,
  observedFinancialScopeFromReceipts,
  validateScopedReceipt,
  validateScopedReceiptAuthorization,
  validateScopedReceiptStructure,
  validateScopedReceiptsOutOfOrder,
  type EstablishedFinancialOutcome,
  type FinancialDowngradeOutcome,
  type RetentionTerms,
  type ResultOrEvidenceReference,
  type ScopedReceipt,
  type ScopedReceiptAggregate,
  type ScopedReceiptAuthentication,
  type ScopedReceiptAuthorizationFailure,
  type ScopedReceiptIngestFailure,
  type ScopedReceiptStructureFailure,
  type TimeQuality,
} from './receipt/scoped-receipt.ts';

export const REYBEAM_CAPABILITY_ID = 'reybeam' as const;

export const REYBEAM_WAVE = 0 as const;

export type ReyBeamWave = typeof REYBEAM_WAVE;

/** Compile-time product posture for Wave 0 (contracts and scaffolding). */
export type ReyBeamWave0Posture = {
  readonly wave: ReyBeamWave;
  readonly domainOnly: true;
  readonly transportEnabled: false;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave0Posture(): ReyBeamWave0Posture {
  return {
    wave: REYBEAM_WAVE,
    domainOnly: true,
    transportEnabled: false,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

export type ReyBeamPackageIdentity = {
  readonly npmName: '@solstice/reybeam';
  readonly capabilityId: typeof REYBEAM_CAPABILITY_ID;
};

export function reybeamPackageIdentity(): ReyBeamPackageIdentity {
  return {
    npmName: '@solstice/reybeam',
    capabilityId: REYBEAM_CAPABILITY_ID,
  };
}