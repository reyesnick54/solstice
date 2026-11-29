/**
 * NEXUS Verified Economic Receipt SDK — read-only verification; no Execution Authority.
 */

export {
  buildEconomicEvidenceCorrelationGraph,
  assertReceiptClassificationTruth,
  assertVerifiedEconomicReceipt,
  deriveReceiptId,
  receiptEvidenceCommitment,
} from './commitment.ts';
export { verHidingCommitment, verRandomHidingSalt, verSimulationVerifyHmac } from './crypto.ts';
export { signVerifiedEconomicReceipt, verifyVerSignature, verSignatureMaterial } from './signing.ts';
export { verifyVerifiedEconomicReceipt, ReceiptVerificationEngine } from './verification.ts';
export { discloseVerReceipt, buildVerDisclosedReceipt, canDiscloseVerProfile } from './privacy.ts';
export { buildEncryptedNexusDelivery, createVerDeliveryTracker } from './delivery.ts';
export { exportVerMachineV1, buildVerHumanRepresentation } from './export.ts';
export { attachVerChainAnchor, buildVerAnchorRecord, verifyVerAnchorRecord } from './anchoring.ts';
export { createVerService, type VerService } from './service.ts';
export { correlateVerEconomicEvidence, deriveCommercialStateHintFromReceipt } from './integration.ts';
export { runVerSandboxScenarios } from './sandbox.ts';