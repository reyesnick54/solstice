/**
 * NEXUS Proof of Economic Intent SDK — simulation-only construction and verification.
 */

export { canonicalEconomicTermsCommitment, validateCanonicalEconomicTerms } from './economic-terms.ts';
export { buildIntentCommitmentMaterial, intentCommitmentId, deriveProofId } from './commitment.ts';
export { signProofOfEconomicIntent, verifyPeiSignature, peiSignatureMaterial } from './signing.ts';
export { verifyProofOfEconomicIntent } from './verification.ts';
export { translateProofToActionIntent } from './translation.ts';
export { tryConsumeInstruction } from './consumption.ts';
export { discloseProof } from './disclosure.ts';
export { buildInvoiceMessage, buildSettlementReceiptMessage } from './nexus-message.ts';
export { peiHidingPayloadCommitment } from './crypto.ts';
export { createPeiService, type PeiService } from './service.ts';
export { PEI_CRYPTO_AGILITY, peiVerifierRegistry } from './agility.ts';
export { PEI_THREAT_CONTROLS } from './threat-model.ts';