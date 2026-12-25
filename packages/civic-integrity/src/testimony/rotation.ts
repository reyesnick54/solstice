/**
 * Proactive Shamir share renewal (Herzberg, Jarecki, Krawczyk, Yung 1995; Desmedt and Jajodia 1997).
 */

import {
  sealEnvelopeHybridKem,
  openEnvelopeHybridKem,
  gf256Mul,
  shamirLagrangeCoefficientAtZero,
  shamirRandomPolynomialWithConstant,
  shamirEvalPolynomialAt,
  type HybridKemEncryptedEnvelope,
  type RandomBytesPort,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import { TESTIMONY_SHARE_THRESHOLD } from './constants.ts';
import type { ShareDestructionAttestationV1, TestimonyCustodianKeyPackageV1 } from './ceremony-types.ts';
import { createEd25519SignatureProvider } from './custodian-keys.ts';
import {
  combineTestimonySharesForVerification,
  testimonySharesToShamir,
  type TestimonyCustodianShare,
} from './shares.ts';
import { verifyTestimonyDataKeyCommitment } from './key-commitment.ts';
import {
  assertTestimonySimulationPermit,
  TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT,
} from './simulation-permit.ts';
import { assertTestimonyVaultDisabledForWave10 } from './flags.ts';
import { gateTestimonyVaultSimulationPath } from './posture.ts';
import { encodeTestimonySubShareAad } from './wire.ts';

function assertTestimonyRenewalSimulationPosture(): void {
  assertTestimonyVaultDisabledForWave10();
  const gate = gateTestimonyVaultSimulationPath();
  if (!gate.allowed) {
    throw new Error('testimony share renewal requires simulation posture');
  }
}

export type TestimonySubShareDeliveryV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.sub_share.v1';
  readonly testimonyId: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly fromCustodianId: string;
  readonly toCustodianId: string;
  readonly commitmentDigest: string;
  readonly envelope: HybridKemEncryptedEnvelope;
}>;

export function subShareCommitmentDigest(input: {
  readonly testimonyId: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly fromCustodianId: string;
  readonly toCustodianId: string;
  readonly subShareBytes: Uint8Array;
}): string {
  return civicRecordDigest('sunrey/civic/testimony_sub_share_commitment/v1', {
    testimonyId: input.testimonyId,
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    fromCustodianId: input.fromCustodianId,
    toCustodianId: input.toCustodianId,
    subShareHex: Buffer.from(input.subShareBytes).toString('hex'),
  });
}

export function oldCustodianCreateSubShare(input: {
  readonly testimonyId: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly fromCustodianId: string;
  readonly toCustodianId: string;
  readonly oldShare: TestimonyCustodianShare;
  readonly recipientKemPublicKey: Uint8Array;
  readonly toShareIndex: number;
  readonly randomBytes?: RandomBytesPort;
  readonly cheatWrongConstant?: boolean;
}): TestimonySubShareDeliveryV1 {
  assertTestimonyRenewalSimulationPosture();
  const bytes = input.oldShare.shareBytes;
  const subShare = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    let constant = bytes[i]! & 0xff;
    if (input.cheatWrongConstant) {
      constant ^= 0xff;
    }
    const poly = shamirRandomPolynomialWithConstant({
      constantByte: constant,
      threshold: TESTIMONY_SHARE_THRESHOLD,
      ...(input.randomBytes !== undefined ? { randomBytes: input.randomBytes } : {}),
    });
    subShare[i] = shamirEvalPolynomialAt(poly, input.toShareIndex);
  }
  const commitmentDigest = subShareCommitmentDigest({
    testimonyId: input.testimonyId,
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    fromCustodianId: input.fromCustodianId,
    toCustodianId: input.toCustodianId,
    subShareBytes: subShare,
  });
  const aad = encodeTestimonySubShareAad({
    testimonyId: input.testimonyId,
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    fromCustodianId: input.fromCustodianId,
    toCustodianId: input.toCustodianId,
  });
  const sealed = sealEnvelopeHybridKem({
    keyId: `subshare-${input.toCustodianId}`,
    keyVersion: input.toVersion,
    purpose: 'DATA_ENCRYPTION',
    recipientPublicKey: input.recipientKemPublicKey,
    plaintext: Buffer.concat([aad, Buffer.from(subShare)]),
  });
  if (!sealed.ok) {
    throw new Error(sealed.error.message);
  }
  return Object.freeze({
    schemaVersion: 'cip.testimony.sub_share.v1',
    testimonyId: input.testimonyId,
    fromVersion: input.fromVersion,
    toVersion: input.toVersion,
    fromCustodianId: input.fromCustodianId,
    toCustodianId: input.toCustodianId,
    commitmentDigest,
    envelope: sealed.value,
  });
}

export function newCustodianOpenSubShare(input: {
  readonly delivery: TestimonySubShareDeliveryV1;
  readonly recipientKemSecretKey: Uint8Array;
}): Uint8Array {
  const opened = openEnvelopeHybridKem(input.recipientKemSecretKey, input.delivery.envelope);
  if (!opened.ok) {
    throw new Error(opened.error.message);
  }
  const aad = encodeTestimonySubShareAad({
    testimonyId: input.delivery.testimonyId,
    fromVersion: input.delivery.fromVersion,
    toVersion: input.delivery.toVersion,
    fromCustodianId: input.delivery.fromCustodianId,
    toCustodianId: input.delivery.toCustodianId,
  });
  const plain = opened.value;
  if (plain.length < aad.length) {
    throw new Error('sub-share plaintext too short');
  }
  const prefix = plain.subarray(0, aad.length);
  if (!prefix.equals(aad)) {
    throw new Error('sub-share AAD prefix mismatch');
  }
  const subShare = plain.subarray(aad.length);
  const digest = subShareCommitmentDigest({
    testimonyId: input.delivery.testimonyId,
    fromVersion: input.delivery.fromVersion,
    toVersion: input.delivery.toVersion,
    fromCustodianId: input.delivery.fromCustodianId,
    toCustodianId: input.delivery.toCustodianId,
    subShareBytes: subShare,
  });
  if (digest !== input.delivery.commitmentDigest) {
    throw new Error('sub-share commitment mismatch');
  }
  return subShare;
}

export function combineRenewedShareForCustodian(input: {
  readonly testimonyId: string;
  readonly toVersion: number;
  readonly toCustodianId: string;
  readonly shareIndex: number;
  readonly participatingOldCustodianIds: readonly string[];
  readonly participatingOldShareIndexes: readonly number[];
  readonly subSharesByFromCustodian: Readonly<Record<string, Uint8Array>>;
}): TestimonyCustodianShare {
  if (input.participatingOldCustodianIds.length < TESTIMONY_SHARE_THRESHOLD) {
    throw new Error('renewal quorum requires three old custodians');
  }
  const length = input.subSharesByFromCustodian[input.participatingOldCustodianIds[0]!]!.length;
  const renewed = new Uint8Array(length);
  const lambdas = input.participatingOldCustodianIds.map((_, i) =>
    shamirLagrangeCoefficientAtZero(
      input.participatingOldShareIndexes,
      input.participatingOldShareIndexes[i]!,
    ),
  );
  for (let byteIdx = 0; byteIdx < length; byteIdx += 1) {
    let acc = 0;
    for (let i = 0; i < input.participatingOldCustodianIds.length; i += 1) {
      const fromId = input.participatingOldCustodianIds[i]!;
      const lambda = lambdas[i]!;
      const y = input.subSharesByFromCustodian[fromId]![byteIdx]! & 0xff;
      acc ^= gf256Mul(lambda, y);
    }
    renewed[byteIdx] = acc & 0xff;
  }
  return Object.freeze({
    custodianId: input.toCustodianId,
    setVersion: input.toVersion,
    shareIndex: input.shareIndex,
    shareBytes: renewed,
  });
}

export function verifyRenewedSharesAgainstCommitment(input: {
  readonly permit: symbol;
  readonly renewedShares: readonly TestimonyCustodianShare[];
  readonly keyCommitmentDigest: string;
}): boolean {
  assertTestimonySimulationPermit(input.permit);
  try {
    const dataKey = combineTestimonySharesForVerification({
      shares: input.renewedShares.slice(0, TESTIMONY_SHARE_THRESHOLD),
    });
    return verifyTestimonyDataKeyCommitment(dataKey, input.keyCommitmentDigest);
  } catch {
    return false;
  }
}

export function sharesFromMixedVersionsFail(input: {
  readonly oldShares: readonly TestimonyCustodianShare[];
  readonly newShares: readonly TestimonyCustodianShare[];
  readonly keyCommitmentDigest: string;
}): boolean {
  const mixed = [input.oldShares[0]!, input.oldShares[1]!, input.newShares[0]!];
  try {
    const dataKey = combineTestimonySharesForVerification({ shares: mixed });
    return !verifyTestimonyDataKeyCommitment(dataKey, input.keyCommitmentDigest);
  } catch {
    return true;
  }
}

export function identifyCheatingOldCustodian(input: {
  readonly permit: symbol;
  readonly testimonyId: string;
  readonly toVersion: number;
  readonly newCustodianIds: readonly string[];
  readonly newShareIndexes: readonly number[];
  readonly participatingOld: readonly TestimonyCustodianShare[];
  readonly deliveries: readonly TestimonySubShareDeliveryV1[];
  readonly keyCommitmentDigest: string;
  readonly recipientSecrets: Readonly<Record<string, Uint8Array>>;
}): string | null {
  const suspects = input.participatingOld.map((s) => s.custodianId);
  for (const excluded of suspects) {
    const subset = input.participatingOld.filter((s) => s.custodianId !== excluded);
    if (subset.length < TESTIMONY_SHARE_THRESHOLD) {
      continue;
    }
    const renewed = buildRenewedSetFromDeliveries({
      testimonyId: input.testimonyId,
      toVersion: input.toVersion,
      newCustodianIds: input.newCustodianIds,
      newShareIndexes: input.newShareIndexes,
      participatingOld: subset,
      deliveries: input.deliveries,
      recipientSecrets: input.recipientSecrets,
    });
    if (
      verifyRenewedSharesAgainstCommitment({
        permit: input.permit,
        renewedShares: renewed,
        keyCommitmentDigest: input.keyCommitmentDigest,
      })
    ) {
      return excluded;
    }
  }
  return null;
}

function buildRenewedSetFromDeliveries(input: {
  readonly testimonyId: string;
  readonly toVersion: number;
  readonly newCustodianIds: readonly string[];
  readonly newShareIndexes: readonly number[];
  readonly participatingOld: readonly TestimonyCustodianShare[];
  readonly deliveries: readonly TestimonySubShareDeliveryV1[];
  readonly recipientSecrets: Readonly<Record<string, Uint8Array>>;
}): TestimonyCustodianShare[] {
  const participatingIds = input.participatingOld.map((s) => s.custodianId);
  const participatingXs = input.participatingOld.map((s) => s.shareIndex);
  const renewed: TestimonyCustodianShare[] = [];
  for (let j = 0; j < input.newCustodianIds.length; j += 1) {
    const toId = input.newCustodianIds[j]!;
    const subSharesByFrom: Record<string, Uint8Array> = {};
    for (const fromId of participatingIds) {
      const delivery = input.deliveries.find(
        (d) => d.fromCustodianId === fromId && d.toCustodianId === toId,
      );
      if (!delivery) {
        throw new Error('missing delivery');
      }
      subSharesByFrom[fromId] = newCustodianOpenSubShare({
        delivery,
        recipientKemSecretKey: input.recipientSecrets[toId]!,
      });
    }
    renewed.push(
      combineRenewedShareForCustodian({
        testimonyId: input.testimonyId,
        toVersion: input.toVersion,
        toCustodianId: toId,
        shareIndex: input.newShareIndexes[j]!,
        participatingOldCustodianIds: participatingIds,
        participatingOldShareIndexes: participatingXs,
        subSharesByFromCustodian: subSharesByFrom,
      }),
    );
  }
  return renewed;
}

export function runProactiveShareRenewal(input: {
  readonly permit: symbol;
  readonly testimonyId: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly keyCommitmentDigest: string;
  readonly participatingOldShares: readonly TestimonyCustodianShare[];
  readonly oldPackages: readonly TestimonyCustodianKeyPackageV1[];
  readonly newPackages: readonly TestimonyCustodianKeyPackageV1[];
  readonly recipientSecrets: Readonly<Record<string, Uint8Array>>;
  readonly randomBytes?: RandomBytesPort;
  readonly cheatFromCustodianId?: string;
}): Readonly<{
  readonly renewedShares: readonly TestimonyCustodianShare[];
  readonly deliveries: readonly TestimonySubShareDeliveryV1[];
}> {
  assertTestimonyRenewalSimulationPosture();
  if (input.participatingOldShares.length < TESTIMONY_SHARE_THRESHOLD) {
    throw new Error('quorum of old custodians required');
  }
  const deliveries: TestimonySubShareDeliveryV1[] = [];
  for (const oldShare of input.participatingOldShares) {
    for (const newPkg of input.newPackages) {
      deliveries.push(
        oldCustodianCreateSubShare({
          testimonyId: input.testimonyId,
          fromVersion: input.fromVersion,
          toVersion: input.toVersion,
          fromCustodianId: oldShare.custodianId,
          toCustodianId: newPkg.custodianId,
          oldShare,
          recipientKemPublicKey: Buffer.from(newPkg.kemPublicKeyBase64, 'base64'),
          toShareIndex:
            input.newPackages.findIndex((p) => p.custodianId === newPkg.custodianId) + 1,
          ...(input.randomBytes !== undefined ? { randomBytes: input.randomBytes } : {}),
          ...(input.cheatFromCustodianId === oldShare.custodianId
            ? { cheatWrongConstant: true }
            : {}),
        }),
      );
    }
  }
  const renewed = buildRenewedSetFromDeliveries({
    testimonyId: input.testimonyId,
    toVersion: input.toVersion,
    newCustodianIds: input.newPackages.map((p) => p.custodianId),
    newShareIndexes: input.newPackages.map((_, idx) => idx + 1),
    participatingOld: input.participatingOldShares,
    deliveries,
    recipientSecrets: input.recipientSecrets,
  });
  if (
    !verifyRenewedSharesAgainstCommitment({
      permit: input.permit,
      renewedShares: renewed,
      keyCommitmentDigest: input.keyCommitmentDigest,
    })
  ) {
    throw new Error('renewed shares failed key commitment check');
  }
  void input.oldPackages;
  return Object.freeze({ renewedShares: Object.freeze(renewed), deliveries: Object.freeze(deliveries) });
}

export function signShareDestructionAttestation(input: {
  readonly testimonyId: string;
  readonly version: number;
  readonly custodianId: string;
  readonly destroyedAtUtc: string;
  readonly ed25519SeedHex: string;
  readonly ed25519PublicKeyHex: string;
}): ShareDestructionAttestationV1 {
  const payload = civicRecordDigest('sunrey/civic/testimony_custodian_set/v1', {
    schemaVersion: 'cip.testimony.share_destruction_sign.v1',
    testimonyId: input.testimonyId,
    version: input.version,
    custodianId: input.custodianId,
    destroyedAtUtc: input.destroyedAtUtc,
  });
  const ed = createEd25519SignatureProvider();
  const signed = ed.signRaw(
    input.ed25519SeedHex,
    input.ed25519PublicKeyHex,
    Buffer.from(payload, 'hex'),
  );
  if (!signed.ok) {
    throw new Error(signed.error.message);
  }
  return Object.freeze({
    schemaVersion: 'cip.testimony.share_destruction.v1',
    testimonyId: input.testimonyId,
    version: input.version,
    custodianId: input.custodianId,
    destroyedAtUtc: input.destroyedAtUtc,
    signatureHex: signed.value.toString('hex'),
  });
}

export { testimonySharesToShamir, TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT };