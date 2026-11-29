/**
 * Cryptographic test vectors for valid and invalid capsule commitments (regression fixtures).
 */

import { materialTermsCommitment, extractMaterialTerms } from './commitment.ts';
import { buildEscFixtureCapsule, ESC_FIXTURE_NOW } from './fixtures.ts';
import { verifyEscSignature } from './signing.ts';
import { verifyEconomicSettlementCapsule } from './verification.ts';
import { escFixtureCredential } from './fixtures.ts';

export const ESC_VALID_CAPSULE_VECTOR = buildEscFixtureCapsule();

export const ESC_INVALID_SIGNATURE_VECTOR = Object.freeze({
  ...buildEscFixtureCapsule(),
  principalSignatureHex: '0'.repeat(64),
});

export const ESC_INVALID_MATERIAL_TERMS_VECTOR = Object.freeze({
  ...buildEscFixtureCapsule(),
  sourceAmountMinor: '99999',
});

export const ESC_INVALID_RECIPIENT_VECTOR = Object.freeze({
  ...buildEscFixtureCapsule(),
  destinationAccountRef: 'acct:forged:recipient',
});

export const ESC_VECTOR_EXPECTATIONS = Object.freeze({
  validSignature: verifyEscSignature(ESC_VALID_CAPSULE_VECTOR, escFixtureCredential()),
  invalidSignature: verifyEscSignature(ESC_INVALID_SIGNATURE_VECTOR, escFixtureCredential()),
  invalidMaterial:
    materialTermsCommitment(extractMaterialTerms(ESC_INVALID_MATERIAL_TERMS_VECTOR)) !==
    ESC_INVALID_MATERIAL_TERMS_VECTOR.materialTermsCommitment,
  validVerification: verifyEconomicSettlementCapsule({
    capsule: ESC_VALID_CAPSULE_VECTOR,
    credential: escFixtureCredential(),
    context: {
      nowUtc: ESC_FIXTURE_NOW,
      tenantId: 'tenant-sim-alice',
      requireQuote: true,
      requireReservation: true,
      requireExecutionAuthorization: true,
    },
  }).valid,
});