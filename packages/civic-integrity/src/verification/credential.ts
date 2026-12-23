import { createHash } from 'node:crypto';

import {
  createDefaultCryptoSuiteRegistry,
  createSecurityProviderCatalog,
  SUITE_SUNREY_ED25519_V1,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import type { VerifierCredential, VerifierCredentialBody, VerifierCredentialPort } from './identity.ts';

function signatureProvider() {
  const suite = createDefaultCryptoSuiteRegistry().get(SUITE_SUNREY_ED25519_V1);
  if (!suite.ok || !suite.value.signatureAlgorithm) {
    throw new TypeError(`CryptoSuite ${SUITE_SUNREY_ED25519_V1} unavailable`);
  }
  const catalog = createSecurityProviderCatalog().signature(suite.value.signatureAlgorithm);
  if (!catalog.ok) {
    throw new TypeError(catalog.error.message);
  }
  return { provider: catalog.value, suiteId: suite.value.suiteId as string };
}

export function fixtureIssuerSeedHex(issuerId: string): string {
  return createHash('sha256').update(`cip.issuer.seed|${issuerId}`).digest('hex');
}

export function credentialBodyDigest(body: VerifierCredentialBody): string {
  return civicRecordDigest('sunrey/civic/verifier_credential_body/v1', {
    pseudonym: body.pseudonym,
    issuerId: body.issuerId,
    tier: body.tier,
    validFromUtc: body.validFromUtc,
    validUntilUtc: body.validUntilUtc,
  });
}

export function issuerPublicKeyFromSeed(seedHex: string, issuerId: string): string {
  const { provider, suiteId } = signatureProvider();
  const derived = provider.fromSeed(seedHex, 'TRANSACTION_SIGNING', suiteId as never, issuerId);
  if (!derived.ok) {
    throw new TypeError(derived.error.message);
  }
  return derived.value.publicKey.publicKeyHex;
}

export function createSimulationVerifierCredentialPort(input: {
  readonly issuerId: string;
  readonly seedHex: string;
  readonly publicKeyHex: string;
}): VerifierCredentialPort {
  const { provider, suiteId } = signatureProvider();

  return Object.freeze({
    issuerId: input.issuerId,
    simulationMode: 'SIMULATION_ISSUER_LINKABLE',
    sign(body: VerifierCredentialBody): VerifierCredential {
      const digest = Buffer.from(credentialBodyDigest(body), 'hex');
      const signed = provider.signRaw(input.seedHex, input.publicKeyHex, digest);
      if (!signed.ok) {
        throw new TypeError(signed.error.message);
      }
      return Object.freeze({
        body,
        signatureSuiteId: suiteId,
        signatureHex: signed.value.toString('hex'),
      });
    },
    verify(credential: VerifierCredential): boolean {
      if (credential.signatureSuiteId !== suiteId || credential.body.issuerId !== input.issuerId) {
        return false;
      }
      const digest = Buffer.from(credentialBodyDigest(credential.body), 'hex');
      const verified = provider.verifyRaw(input.publicKeyHex, digest, credential.signatureHex);
      return verified.ok;
    },
  });
}