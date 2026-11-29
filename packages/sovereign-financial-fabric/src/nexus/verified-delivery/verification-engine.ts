import { attestationBodyCommitment } from './commitment.ts';
import { attestationSignatureMaterial, vdelSimulationHmacHex, vdelSimulationVerifyHmac } from './crypto.ts';
import { distinctIndependentParties } from './policies.ts';
import {
  evidenceSourcePartyTrust,
  type DeliveryAssuranceClassification,
  type DeliveryEvidenceSourceKind,
} from './taxonomy.ts';
import type {
  ContractualDeliverySpecification,
  DeliveryAttestation,
  DeliveryEvidencePolicy,
  VdelSigningCredential,
  VerifiedDeliveryObservation,
} from './types.ts';

export type DeliveryVerificationContext = {
  readonly nowUtc: string;
  readonly specification: ContractualDeliverySpecification;
  readonly policy: DeliveryEvidencePolicy;
  readonly credentials: readonly VdelSigningCredential[];
  readonly priorAttestationIds: ReadonlySet<string>;
};

export type DeliveryVerificationResult = {
  readonly assuranceClassification: DeliveryAssuranceClassification;
  readonly reasons: readonly string[];
  readonly observations: readonly VerifiedDeliveryObservation[];
  readonly authorizedQuantity: string;
  readonly sourceAuthenticOnly: boolean;
  readonly economicTruthProven: boolean;
};

function qtyNum(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function credentialFor(
  credentials: readonly VdelSigningCredential[],
  signerRef: string,
  nowUtc: string,
): VdelSigningCredential | null {
  const row = credentials.find((c) => c.principalRef === signerRef);
  if (!row) {
    return null;
  }
  if (row.revokedAt !== null) {
    return null;
  }
  if (Date.parse(nowUtc) > Date.parse(row.expiresAt)) {
    return null;
  }
  return row;
}

function verifyAttestationSignature(attestation: DeliveryAttestation, credential: VdelSigningCredential): boolean {
  const material = attestationSignatureMaterial({
    attestationId: attestation.attestationId,
    agreementRef: attestation.agreementRef,
    reportedDeliveryQuantity: attestation.reportedDeliveryQuantity,
    measurementPeriodStart: attestation.measurementPeriodStart,
    measurementPeriodEnd: attestation.measurementPeriodEnd,
    evidenceSource: attestation.evidenceSource,
  });
  return vdelSimulationVerifyHmac(credential.secretUtf8, material, attestation.signatureHex);
}

function withinDeliveryWindow(spec: ContractualDeliverySpecification, attestation: DeliveryAttestation): boolean {
  const winStart = Date.parse(spec.deliveryWindowStart);
  const winEnd = Date.parse(spec.deliveryWindowEnd);
  const pStart = Date.parse(attestation.measurementPeriodStart);
  const pEnd = Date.parse(attestation.measurementPeriodEnd);
  return pStart >= winStart && pEnd <= winEnd;
}

function freshnessOk(policy: DeliveryEvidencePolicy, attestation: DeliveryAttestation, nowUtc: string): boolean {
  const ageSec = (Date.parse(nowUtc) - Date.parse(attestation.attestationTimestamp)) / 1000;
  return ageSec <= policy.minimumEvidenceFreshnessSeconds;
}

function toleranceOk(
  policy: DeliveryEvidencePolicy,
  spec: ContractualDeliverySpecification,
  reportedQty: string,
): boolean {
  const tol = Number(policy.permittedMeasurementToleranceRatio);
  const contracted = qtyNum(spec.contractedResourceQuantity);
  const reported = qtyNum(reportedQty);
  if (contracted <= 0) {
    return reported <= 0;
  }
  return reported <= contracted * (1 + tol);
}

export function signDeliveryAttestation(
  attestation: Omit<DeliveryAttestation, 'signatureHex' | 'verificationStatus'>,
  credential: VdelSigningCredential,
): DeliveryAttestation {
  const material = attestationSignatureMaterial({
    attestationId: attestation.attestationId,
    agreementRef: attestation.agreementRef,
    reportedDeliveryQuantity: attestation.reportedDeliveryQuantity,
    measurementPeriodStart: attestation.measurementPeriodStart,
    measurementPeriodEnd: attestation.measurementPeriodEnd,
    evidenceSource: attestation.evidenceSource,
  });
  const signatureHex = vdelSimulationHmacHex(credential.secretUtf8, material);
  return Object.freeze({
    ...attestation,
    signatureHex,
    verificationStatus: 'PENDING',
  });
}

type AttestationEval = {
  readonly attestation: DeliveryAttestation;
  readonly signatureValid: boolean;
  readonly accepted: boolean;
  readonly reasons: string[];
};

function evaluateOneAttestation(
  ctx: DeliveryVerificationContext,
  attestation: DeliveryAttestation,
): AttestationEval {
  const reasons: string[] = [];
  if (ctx.priorAttestationIds.has(attestation.attestationId)) {
    reasons.push('DUPLICATE_DELIVERY_CLAIM');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  if (attestation.agreementRef !== ctx.specification.agreementRef) {
    reasons.push('CONTRACTUAL_SCOPE_MISMATCH');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  if (attestation.measurementUnit !== ctx.specification.measurementUnit) {
    reasons.push('MEASUREMENT_UNIT_INCONSISTENT');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  if (!withinDeliveryWindow(ctx.specification, attestation)) {
    reasons.push('DELIVERY_WINDOW_VIOLATION');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  if (!freshnessOk(ctx.policy, attestation, ctx.nowUtc)) {
    reasons.push('EVIDENCE_NOT_FRESH');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  const cred = credentialFor(ctx.credentials, attestation.signerIdentityRef, ctx.nowUtc);
  if (!cred) {
    reasons.push('SIGNER_CREDENTIAL_INVALID');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  const signatureValid = verifyAttestationSignature(attestation, cred);
  if (!signatureValid) {
    reasons.push('SIGNATURE_INVALID');
    return { attestation, signatureValid: false, accepted: false, reasons };
  }
  void attestationBodyCommitment(attestation);
  if (!toleranceOk(ctx.policy, ctx.specification, attestation.reportedDeliveryQuantity)) {
    reasons.push('QUANTITY_EXCEEDS_TOLERANCE');
    return { attestation, signatureValid: true, accepted: false, reasons };
  }
  return { attestation, signatureValid: true, accepted: true, reasons };
}

function classifyAssurance(
  evals: readonly AttestationEval[],
  policy: DeliveryEvidencePolicy,
  spec: ContractualDeliverySpecification,
): DeliveryAssuranceClassification {
  const accepted = evals.filter((row) => row.accepted);
  if (accepted.length === 0) {
    if (evals.some((row) => row.signatureValid)) {
      return 'AUTHENTICATED';
    }
    if (evals.length > 0) {
      return evals.some((row) => row.reasons.includes('DUPLICATE_DELIVERY_CLAIM')) ? 'REJECTED' : 'INSUFFICIENT_EVIDENCE';
    }
    return 'INSUFFICIENT_EVIDENCE';
  }

  const sources = accepted.map((row) => row.attestation.evidenceSource);
  const independentParties = distinctIndependentParties(sources);
  const required = policy.requiredIndependentSourceParties;
  const hasProviderOnly =
    sources.length > 0 && sources.every((s) => evidenceSourcePartyTrust(s) === 'PROVIDER_CONTROLLED');

  if (hasProviderOnly && required > 0) {
    return 'AUTHENTICATED';
  }

  const quantities = accepted.map((row) => qtyNum(row.attestation.reportedDeliveryQuantity));
  const maxQ = Math.max(...quantities);
  const minQ = Math.min(...quantities);
  if (quantities.length > 1 && maxQ !== minQ) {
    if (policy.conflictResolutionRule === 'DISPUTE_ON_CONFLICT') {
      return 'DISPUTED';
    }
  }

  if (independentParties.size < required) {
    return accepted.length > 1 ? 'CORROBORATED' : 'AUTHENTICATED';
  }

  const totalVerified = accepted.reduce((sum, row) => sum + qtyNum(row.attestation.reportedDeliveryQuantity), 0);
  const contracted = qtyNum(spec.contractedResourceQuantity);
  if (totalVerified >= contracted) {
    return 'VERIFIED';
  }
  if (totalVerified > 0 && spec.partialFulfillment.partialAllowed) {
    return 'PARTIALLY_VERIFIED';
  }
  return independentParties.size >= required ? 'VERIFIED' : 'CORROBORATED';
}

export function evaluateDeliveryEvidence(
  ctx: DeliveryVerificationContext,
  attestations: readonly DeliveryAttestation[],
): DeliveryVerificationResult {
  const reasons: string[] = [];
  const evals = attestations.map((row) => evaluateOneAttestation(ctx, row));
  for (const ev of evals) {
    reasons.push(...ev.reasons);
  }

  const accepted = evals.filter((row) => row.accepted);
  const observations: VerifiedDeliveryObservation[] = accepted.map((row) =>
    Object.freeze({
      observationId: `obs:${row.attestation.attestationId}`,
      attestationId: row.attestation.attestationId,
      assuranceClassification: 'REPORTED' as DeliveryAssuranceClassification,
      authorizedQuantity: row.attestation.reportedDeliveryQuantity,
      measurementPeriodStart: row.attestation.measurementPeriodStart,
      measurementPeriodEnd: row.attestation.measurementPeriodEnd,
    }),
  );

  let authorizedQuantity = '0';
  if (accepted.length > 0) {
    const qty = accepted.reduce((sum, row) => sum + qtyNum(row.attestation.reportedDeliveryQuantity), 0);
    authorizedQuantity = qty.toString();
  }

  const assurance = classifyAssurance(evals, ctx.policy, ctx.specification);
  const thresholdRank = assuranceRank(assurance);
  const requiredRank = assuranceRank(ctx.specification.evidenceAssuranceThreshold);
  const economicTruthProven =
    thresholdRank >= requiredRank &&
    (assurance === 'VERIFIED' || assurance === 'PARTIALLY_VERIFIED' || assurance === 'CORROBORATED');

  if (assurance === 'DISPUTED') {
    reasons.push('DISPUTE_OPEN');
  }

  const sourceAuthenticOnly =
    assurance === 'REPORTED' || assurance === 'AUTHENTICATED' || (accepted.length > 0 && !economicTruthProven);

  return Object.freeze({
    assuranceClassification: assurance,
    reasons: Object.freeze([...new Set(reasons)]),
    observations: Object.freeze(observations),
    authorizedQuantity,
    sourceAuthenticOnly,
    economicTruthProven,
  });
}

function assuranceRank(c: DeliveryAssuranceClassification): number {
  const order: DeliveryAssuranceClassification[] = [
    'INSUFFICIENT_EVIDENCE',
    'REJECTED',
    'REPORTED',
    'AUTHENTICATED',
    'CORROBORATED',
    'PARTIALLY_VERIFIED',
    'VERIFIED',
    'DISPUTED',
  ];
  return order.indexOf(c);
}

export function requiredSourcesSatisfied(
  policy: DeliveryEvidencePolicy,
  present: readonly DeliveryEvidenceSourceKind[],
): boolean {
  return policy.requiredEvidenceSources.every((req) => present.includes(req));
}