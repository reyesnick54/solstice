import { asUtcInstant } from '@solstice/domain';
import { ParticipationTokenKeyRegistry } from '@solstice/civic-integrity/privacy';
import { VerifierIssuerRegistry, issuerPublicKeyFromSeed } from '@solstice/civic-integrity';
import { createCivicVerificationApiRuntime, type CivicVerificationApiRuntime } from '@solstice/civic-integrity/api';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

let cached: Promise<CivicVerificationApiRuntime> | undefined;
let injected: CivicVerificationApiRuntime | undefined;

export function injectCivicVerificationRuntimeForTests(runtime: CivicVerificationApiRuntime): void {
  injected = runtime;
  cached = Promise.resolve(runtime);
}

export function simulationCivicVerificationRuntime(): Promise<CivicVerificationApiRuntime> {
  if (injected) {
    return Promise.resolve(injected);
  }
  if (!cached) {
    cached = bootstrap();
  }
  return cached;
}

async function bootstrap(): Promise<CivicVerificationApiRuntime> {
  const issuers = new VerifierIssuerRegistry();
  issuers.apply({
    op: 'ADD',
    issuer: {
      issuerId: 'issuer.sim.wave9',
      suiteId: SUITE_SUNREY_ED25519_V1,
      publicKeyHex: issuerPublicKeyFromSeed('0a'.repeat(32), 'issuer.sim.wave9'),
    },
    approvers: ['approver.a', 'approver.b'],
  });
  const tokenKeys = new ParticipationTokenKeyRegistry();
  return createCivicVerificationApiRuntime({
    issuerRegistry: issuers,
    tokenKeys,
    epochs: [
      {
        epochId: 'epoch:v:wave9:1',
        epochStartUtc: asUtcInstant('2026-07-20T00:00:00.000Z'),
        beaconDigest: 'cc'.repeat(32),
        claims: [
          Object.freeze({
            claimId: 'claim.wave9.a',
            claimKind: 'FACT' as const,
            subjectId: 'inst.alpina.finance.ministry',
            languages: Object.freeze(['en']),
          }),
        ],
        goldItems: Object.freeze([
          Object.freeze({ claimId: 'claim.gold.wave9.1', adjudicatedOutcome: 'CORROBORATED' as const }),
        ]),
        shareMinorByEpochPseudonym: Object.freeze({}),
      },
    ],
  });
}