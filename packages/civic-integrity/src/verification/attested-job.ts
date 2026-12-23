/**
 * P7.4: the verification epoch runs inside an attested job, and viewpoints never leave it.
 *
 * AttestedComputePort is the seam for a real enclave provider. SimulatedAttestedEnclave
 * (label SIMULATION_ATTESTATION) runs runVerificationEpochGate in process, returns only what may leave the
 * job (capped weights and clusters by epoch pseudonym, per-claim targets, conditions and gate metrics, model
 * digests, updated Wilson counters by recordPseudonym for the sealed store) and signs an attestation
 * {codeDigest, inputDigest, outputDigest, parameterSetVersion} with a registered attestation key
 * (attestation-keys.ts, Ed25519 + ML-DSA-65 hybrid). Per-voter b_v and f_v are never in the output.
 *
 * SealedEpochStateStore holds the epoch's psi_e → recordPseudonym mapping sealed under the hybrid KEM and
 * erases it when the challenge window closes; the only cross-epoch state kept per recordPseudonym is the
 * Wilson counters. Each erasure is an event with digests only.
 *
 * Replay levels: public replay re-derives every gate decision from anchored reveals and the published
 * capped weights; sealed replay (an auditor holding the sealed inputs before erasure) re-runs the job and
 * must reproduce the output digest in the attestation.
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { runVerificationEpochGate, type GateEpochInput, type GateEpochOutcome } from '../gate/runtime.ts';
import type { AttestationKeyRegistrationV1 } from '../privacy/attestation-keys.ts';
import {
  coSignPrivacyPlaneRecord,
  verifyPrivacyHybridCoSignature,
  type PrivacyHybridCoSignatureV1,
  type PrivacyHybridKeyMaterial,
} from '../privacy/hybrid-co-sign.ts';
import { openPrivacyBlob, sealPrivacyBlob, type SealedPrivacyBlobV1 } from '../privacy/sealed-state.ts';
import { compareCodeUnits } from './fixed.ts';
import { ballotCorrectForOutcome, type TrackRecordCounters } from './track-record.ts';

export const ATTESTED_JOB_LABEL = 'SIMULATION_ATTESTATION' as const;
export const VERIFICATION_JOB_CODE_DIGEST = civicDomainDigest(
  'sunrey/civic/attested_job_code/v1',
  encodeString('civic-integrity/verification/runVerificationEpochGate@wave7'),
);

export type AttestedClaimOutput = Readonly<{
  readonly claimId: string;
  readonly target: GateEpochOutcome['claims'][number]['target'];
  readonly conditions: GateEpochOutcome['claims'][number]['conditions'];
  readonly coreInterceptQ32: string | null;
  readonly coreLevelQ32: string | null;
  readonly weightedSupportQ32: string;
  readonly supportingDispersionQ32: string;
  readonly opposingDispersionQ32: string;
  readonly coordinationFlagged: boolean;
}>;

/** Everything that may leave the job. No viewpoint factor or intercept per voter appears here. */
export type AttestedEpochOutput = Readonly<{
  readonly epochId: string;
  readonly parameterSetVersion: string;
  readonly cappedWeights: readonly (readonly [string, string])[];
  readonly clusters: readonly (readonly string[])[];
  readonly claims: readonly AttestedClaimOutput[];
  readonly coreModelDigest: string;
  readonly foldedModelDigest: string;
  readonly collusionRecordDigest: string;
  /** Updated counters by recordPseudonym; for the sealed track-record store only, never published. */
  readonly updatedCounters: readonly (readonly [string, string, string])[];
}>;

export type EpochAttestationV1 = Readonly<{
  readonly schemaVersion: 'cip.verification_epoch_attestation.v1';
  readonly label: typeof ATTESTED_JOB_LABEL;
  readonly attestationKeyId: string;
  readonly codeDigest: string;
  readonly inputDigest: string;
  readonly outputDigest: string;
  readonly parameterSetVersion: string;
  readonly attestationDigest: string;
}>;

export type AttestedEpochResult = Readonly<{
  readonly output: AttestedEpochOutput;
  readonly attestation: EpochAttestationV1;
  readonly coSignature: PrivacyHybridCoSignatureV1;
}>;

export interface AttestedComputePort {
  runEpoch(input: GateEpochInput): Promise<AttestedEpochResult>;
}

/** Digest of every input the job reads (ballots, verifiers, counters, core membership, claims, params, beacon). */
export function attestedJobInputDigest(input: GateEpochInput): string {
  return civicRecordDigest('sunrey/civic/attested_job_input/v1', {
    epochId: input.epochId,
    parameterSetVersion: input.params.parameterSetVersion,
    beaconSeed: Buffer.from(input.beaconSeed).toString('hex'),
    verifiers: [...input.verifiers]
      .map((v) => [v.epochPseudonym, v.recordPseudonym, v.issuerId])
      .sort((a, b) => compareCodeUnits(a[0]!, b[0]!)),
    trackRecords: [...input.trackRecords.entries()]
      .map(([rec, c]) => [rec, c.correct.toString(10), c.total.toString(10)])
      .sort((a, b) => compareCodeUnits(a[0]!, b[0]!)),
    coreMembers: [...input.coreMembership.members].sort(compareCodeUnits),
    ballots: [...input.ballots]
      .map((b) => [b.claimId, b.nullifier, b.epochPseudonym, b.rating.toString(10), b.revealState])
      .sort((a, b) => compareCodeUnits(`${a[0]}\0${a[1]}`, `${b[0]}\0${b[1]}`)),
    claims: input.claims.map((c) => String(c.claim.claimId)).sort(compareCodeUnits),
    rollingWindowDigest: input.currentBallotDigest ?? '',
  });
}

export function attestedJobOutputDigest(output: AttestedEpochOutput): string {
  return civicRecordDigest('sunrey/civic/attested_job_output/v1', { ...output });
}

function toOutput(input: GateEpochInput, outcome: GateEpochOutcome): AttestedEpochOutput {
  const q = (v: bigint | null | undefined): string | null => (v === null || v === undefined ? null : v.toString(10));
  const recordOf = new Map(input.verifiers.map((v) => [v.epochPseudonym, v.recordPseudonym] as const));
  const counters = new Map<string, TrackRecordCounters>(input.trackRecords);
  const status = new Map(outcome.claims.map((c) => [c.claimId, c.target] as const));
  for (const b of input.ballots) {
    const s = status.get(b.claimId);
    const rec = recordOf.get(b.epochPseudonym);
    if (!rec || b.revealState !== 'REVEALED' || (s !== 'CORROBORATED' && s !== 'DISPUTED')) continue;
    const prev = counters.get(rec) ?? { correct: 0n, total: 0n };
    counters.set(rec, { correct: prev.correct + (ballotCorrectForOutcome(b.rating, s) ? 1n : 0n), total: prev.total + 1n });
  }
  return Object.freeze({
    epochId: input.epochId,
    parameterSetVersion: input.params.parameterSetVersion,
    cappedWeights: Object.freeze(
      [...outcome.cappedWeights.entries()]
        .sort((a, b) => compareCodeUnits(a[0], b[0]))
        .map(([psi, w]) => Object.freeze([psi, w.toString(10)] as const)),
    ),
    clusters: Object.freeze(outcome.clusters.map((c) => Object.freeze([...c]))),
    claims: Object.freeze(
      outcome.claims.map((c) =>
        Object.freeze({
          claimId: c.claimId,
          target: c.target,
          conditions: c.conditions,
          coreInterceptQ32: q(c.metrics.coreInterceptQ32),
          coreLevelQ32: q(c.metrics.coreLevelQ32),
          weightedSupportQ32: c.metrics.weightedSupportQ32.toString(10),
          supportingDispersionQ32: c.metrics.supportingDispersionQ32.toString(10),
          opposingDispersionQ32: c.metrics.opposingDispersionQ32.toString(10),
          coordinationFlagged: c.metrics.coordinationFlagged,
        }),
      ),
    ),
    coreModelDigest: outcome.coreModel.digest,
    foldedModelDigest: outcome.folded.digest,
    collusionRecordDigest: outcome.collusionRecordDigest,
    updatedCounters: Object.freeze(
      [...counters.entries()]
        .sort((a, b) => compareCodeUnits(a[0], b[0]))
        .map(([rec, c]) => Object.freeze([rec, c.correct.toString(10), c.total.toString(10)] as const)),
    ),
  });
}

/** In-process stand-in for an enclave. Same port as a real provider; label SIMULATION_ATTESTATION. */
export class SimulatedAttestedEnclave implements AttestedComputePort {
  private readonly attestationKeyId: string;
  private readonly keys: PrivacyHybridKeyMaterial;

  constructor(attestationKeyId: string, keys: PrivacyHybridKeyMaterial) {
    this.attestationKeyId = attestationKeyId;
    this.keys = keys;
  }

  async runEpoch(input: GateEpochInput): Promise<AttestedEpochResult> {
    const outcome = runVerificationEpochGate(input);
    const output = toOutput(input, outcome);
    const body = {
      schemaVersion: 'cip.verification_epoch_attestation.v1' as const,
      label: ATTESTED_JOB_LABEL,
      attestationKeyId: this.attestationKeyId,
      codeDigest: VERIFICATION_JOB_CODE_DIGEST,
      inputDigest: attestedJobInputDigest(input),
      outputDigest: attestedJobOutputDigest(output),
      parameterSetVersion: input.params.parameterSetVersion,
    };
    const attestation = Object.freeze({ ...body, attestationDigest: civicRecordDigest('sunrey/civic/verification_epoch_attestation/v1', body) });
    const coSignature = coSignPrivacyPlaneRecord({
      recordKind: 'cip.verification_epoch_attestation.v1',
      recordDigest: attestation.attestationDigest,
      keys: this.keys,
      keyId: this.attestationKeyId,
    });
    return Object.freeze({ output, attestation, coSignature });
  }
}

/** Verify an attestation against the job output and a registered attestation key. */
export function verifyEpochAttestation(input: {
  readonly result: AttestedEpochResult;
  readonly registration: AttestationKeyRegistrationV1;
}): boolean {
  const { attestation, coSignature, output } = input.result;
  const { attestationDigest, ...body } = attestation;
  return (
    attestation.label === ATTESTED_JOB_LABEL &&
    attestation.codeDigest === VERIFICATION_JOB_CODE_DIGEST &&
    attestation.attestationKeyId === input.registration.attestationKeyId &&
    civicRecordDigest('sunrey/civic/verification_epoch_attestation/v1', body) === attestationDigest &&
    attestedJobOutputDigest(output) === attestation.outputDigest &&
    coSignature.recordDigest === attestationDigest &&
    coSignature.classicalPublicKeyHex === input.registration.classicalPublicKeyHex &&
    coSignature.postQuantumPublicKeyHex === input.registration.postQuantumPublicKeyHex &&
    verifyPrivacyHybridCoSignature(coSignature)
  );
}

export type EpochErasureEventV1 = Readonly<{
  readonly schemaVersion: 'cip.verification_epoch_erasure.v1';
  readonly epochId: string;
  readonly erasedBlobDigest: string;
  readonly erasedAtUtc: string;
  readonly eventDigest: string;
}>;

/** Sealed psi_e → recordPseudonym mapping per epoch, erased when the challenge window closes. */
export class SealedEpochStateStore {
  private readonly blobs = new Map<string, SealedPrivacyBlobV1>();
  readonly erasures: EpochErasureEventV1[] = [];

  private readonly recipientPublicKey: Uint8Array;
  private readonly keyId: string;

  constructor(recipientPublicKey: Uint8Array, keyId: string) {
    this.recipientPublicKey = recipientPublicKey;
    this.keyId = keyId;
  }

  sealMapping(epochId: string, mapping: readonly (readonly [string, string])[]): SealedPrivacyBlobV1 {
    if (this.blobs.has(epochId)) throw new Error('mapping already sealed for this epoch');
    const blob = sealPrivacyBlob({
      blobId: `psi_e_mapping:${epochId}`,
      purpose: 'PSI_E_MAPPING',
      plaintext: [...mapping].sort((a, b) => compareCodeUnits(a[0], b[0])),
      recipientPublicKey: this.recipientPublicKey,
      keyId: this.keyId,
      keyVersion: 1,
    });
    this.blobs.set(epochId, blob);
    return blob;
  }

  openMapping(epochId: string, recipientSecretKey: Uint8Array): readonly (readonly [string, string])[] | undefined {
    const blob = this.blobs.get(epochId);
    return blob ? openPrivacyBlob<readonly (readonly [string, string])[]>(recipientSecretKey, blob) : undefined;
  }

  /** Delete the epoch's sealed mapping once its challenge window has closed. */
  eraseAtWindowClose(input: { readonly epochId: string; readonly windowClosed: boolean; readonly erasedAtUtc: string }): EpochErasureEventV1 | null {
    if (!input.windowClosed) return null;
    const blob = this.blobs.get(input.epochId);
    if (!blob) return null;
    this.blobs.delete(input.epochId);
    const body = {
      schemaVersion: 'cip.verification_epoch_erasure.v1' as const,
      epochId: input.epochId,
      erasedBlobDigest: civicRecordDigest('sunrey/civic/sealed_blob_digest/v1', { blob: JSON.stringify(blob) }),
      erasedAtUtc: input.erasedAtUtc,
    };
    const event = Object.freeze({ ...body, eventDigest: civicRecordDigest('sunrey/civic/verification_epoch_erasure/v1', body) });
    this.erasures.push(event);
    return event;
  }
}
