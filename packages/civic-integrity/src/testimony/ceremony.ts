/**
 * Threshold testimony custodian-set ceremony (simulation).
 * Pattern: packages/security/src/ceremony/session.ts (CeremonySession).
 */

import { createEd25519SignatureProvider } from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import {
  civicTestimonyCustodianSetActivationPurpose,
  type CivicAnchoredTestimonyCustodianSetActivation,
} from './anchor-purposes.ts';
import type {
  TestimonyCustodianKeyPackageV1,
  TestimonyCustodianSetActivationV1,
  TestimonyDecapsulationChallengeV1,
  TestimonyDecapsulationProofV1,
} from './ceremony-types.ts';
import {
  createDecapsulationChallenge,
  custodianSetDigestFromPackages,
  verifyCustodianProofOfPossession,
  verifyDecapsulationProof,
  type SimulatedCustodianPrivateMaterial,
} from './custodian-keys.ts';
import { TESTIMONY_CUSTODIAN_COUNT } from './constants.ts';
import { assertTestimonyVaultDisabledForWave10 } from './flags.ts';
import { gateTestimonyVaultSimulationPath } from './posture.ts';
import { encodeCustodianSetActivationSigningPayload } from './wire.ts';

export type TestimonyCeremonyResult<T> =
  | Readonly<{ readonly ok: true; readonly value: T }>
  | Readonly<{ readonly ok: false; readonly code: string; readonly message: string }>;

function ceremonyErr(code: string, message: string): TestimonyCeremonyResult<never> {
  return Object.freeze({ ok: false, code, message });
}

function ceremonyOk<T>(value: T): TestimonyCeremonyResult<T> {
  return Object.freeze({ ok: true, value });
}

export class TestimonyCustodianCeremonySession {
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
  private readonly packages = new Map<string, TestimonyCustodianKeyPackageV1>();
  private readonly decapsProofs = new Map<string, TestimonyDecapsulationProofV1>();
  private readonly signatures = new Map<string, string>();
  private readonly operatorApprovals = new Set<string>();
  private activated: TestimonyCustodianSetActivationV1 | null = null;
  private readonly now: () => string;

  constructor(input: {
    readonly ceremonyId: string;
    readonly custodianSetId: string;
    readonly version: number;
    readonly clock?: () => string;
  }) {
    assertTestimonyVaultDisabledForWave10();
    const gate = gateTestimonyVaultSimulationPath();
    if (!gate.allowed) {
      throw new Error('testimony custodian ceremony requires simulation posture');
    }
    this.ceremonyId = input.ceremonyId;
    this.custodianSetId = input.custodianSetId;
    this.version = input.version;
    this.now = input.clock ?? (() => new Date().toISOString());
  }

  submitKeyPackage(pkg: TestimonyCustodianKeyPackageV1): TestimonyCeremonyResult<true> {
    if (pkg.ceremonyId !== this.ceremonyId || pkg.custodianSetId !== this.custodianSetId) {
      return ceremonyErr('PACKAGE_MISMATCH', 'key package ceremony or set mismatch');
    }
    if (!verifyCustodianProofOfPossession(pkg)) {
      return ceremonyErr('POP_INVALID', 'proof of possession invalid');
    }
    this.packages.set(pkg.custodianId, pkg);
    return ceremonyOk(true);
  }

  submitDecapsulationProof(input: {
    readonly pkg: TestimonyCustodianKeyPackageV1;
    readonly material: SimulatedCustodianPrivateMaterial;
    readonly challenge: TestimonyDecapsulationChallengeV1;
    readonly proof: TestimonyDecapsulationProofV1;
  }): TestimonyCeremonyResult<true> {
    if (
      !verifyDecapsulationProof({
        keyPackage: input.pkg,
        material: input.material,
        challenge: input.challenge,
        proof: input.proof,
      })
    ) {
      return ceremonyErr('DECAPS_INVALID', 'decapsulation proof invalid');
    }
    this.decapsProofs.set(input.pkg.custodianId, input.proof);
    return ceremonyOk(true);
  }

  submitCustodianSetSignature(input: {
    readonly custodianId: string;
    readonly ed25519SeedHex: string;
    readonly signatureHex: string;
  }): TestimonyCeremonyResult<true> {
    const pkg = this.packages.get(input.custodianId);
    if (!pkg) {
      return ceremonyErr('MISSING_PACKAGE', 'custodian package missing');
    }
    const setDigest = custodianSetDigestFromPackages([...this.packages.values()]);
    const payload = encodeCustodianSetActivationSigningPayload({
      ceremonyId: this.ceremonyId,
      custodianSetId: this.custodianSetId,
      version: this.version,
      setDigest,
    });
    const ed = createEd25519SignatureProvider();
    const valid = ed.verifyRaw(pkg.ed25519PublicKeyHex, payload, input.signatureHex);
    if (!valid.ok) {
      return ceremonyErr('SIGNATURE_INVALID', 'custodian set signature invalid');
    }
    this.signatures.set(input.custodianId, input.signatureHex);
    return ceremonyOk(true);
  }

  recordOperatorApproval(operatorId: string): void {
    this.operatorApprovals.add(operatorId);
  }

  activateCustodianSet(): TestimonyCeremonyResult<TestimonyCustodianSetActivationV1> {
    if (this.packages.size !== TESTIMONY_CUSTODIAN_COUNT) {
      return ceremonyErr('INCOMPLETE_PACKAGES', 'all five custodian key packages required');
    }
    for (const pkg of this.packages.values()) {
      if (!verifyCustodianProofOfPossession(pkg)) {
        return ceremonyErr('POP_INVALID', 'proof of possession invalid');
      }
      if (!this.decapsProofs.has(pkg.custodianId)) {
        return ceremonyErr('DECAPS_MISSING', 'decapsulation proof missing');
      }
    }
    if (this.signatures.size !== TESTIMONY_CUSTODIAN_COUNT) {
      return ceremonyErr('SIGNATURES_INCOMPLETE', 'all five custodian signatures required');
    }
    if (this.operatorApprovals.size < 2) {
      return ceremonyErr('OPERATOR_APPROVALS', 'two operator approvals required');
    }
    const setDigest = custodianSetDigestFromPackages([...this.packages.values()]);
    const activation: TestimonyCustodianSetActivationV1 = Object.freeze({
      schemaVersion: 'cip.testimony.custodian_set_activation.v1',
      ceremonyId: this.ceremonyId,
      custodianSetId: this.custodianSetId,
      version: this.version,
      setDigest,
      keyPackages: Object.freeze([...this.packages.values()].sort((a, b) =>
        a.custodianId.localeCompare(b.custodianId),
      )),
      decapsulationProofs: Object.freeze([...this.decapsProofs.values()]),
      custodianSignaturesHex: Object.freeze(Object.fromEntries(this.signatures.entries())),
      operatorApprovals: Object.freeze([...this.operatorApprovals]),
      activatedAtUtc: this.now(),
    });
    this.activated = activation;
    return ceremonyOk(activation);
  }

  getActivation(): TestimonyCustodianSetActivationV1 | null {
    return this.activated;
  }

  buildAnchoredActivationRecord(): CivicAnchoredTestimonyCustodianSetActivation | null {
    const activation = this.activated;
    if (!activation) {
      return null;
    }
    const purpose = civicTestimonyCustodianSetActivationPurpose({
      custodianSetId: activation.custodianSetId,
      version: activation.version,
    });
    return Object.freeze({
      schemaId: 'sunrey.civic_integrity.testimony_custodian_set_activation.v1',
      custodianSetId: activation.custodianSetId,
      version: activation.version,
      setDigest: activation.setDigest,
      activatedAtUtc: activation.activatedAtUtc,
      purpose,
    });
  }
}

export function signCustodianSetForActivation(input: {
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
  readonly setDigest: string;
  readonly ed25519SeedHex: string;
  readonly ed25519PublicKeyHex: string;
}): string {
  const payload = encodeCustodianSetActivationSigningPayload({
    ceremonyId: input.ceremonyId,
    custodianSetId: input.custodianSetId,
    version: input.version,
    setDigest: input.setDigest,
  });
  const ed = createEd25519SignatureProvider();
  const signed = ed.signRaw(input.ed25519SeedHex, input.ed25519PublicKeyHex, payload);
  if (!signed.ok) {
    throw new Error(signed.error.message);
  }
  return signed.value.toString('hex');
}

export function buildDecapsulationChallenges(
  packages: readonly TestimonyCustodianKeyPackageV1[],
): Map<string, TestimonyDecapsulationChallengeV1> {
  const out = new Map<string, TestimonyDecapsulationChallengeV1>();
  for (const pkg of packages) {
    const pub = Buffer.from(pkg.kemPublicKeyBase64, 'base64');
    out.set(pkg.custodianId, createDecapsulationChallenge(pub));
  }
  return out;
}

export function testimonyActivationRecordDigest(activation: TestimonyCustodianSetActivationV1): string {
  return civicRecordDigest('sunrey/civic/testimony_custodian_set/v1', activation);
}