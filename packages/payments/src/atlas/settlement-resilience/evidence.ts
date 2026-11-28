import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';

import {
  SETTLEMENT_EXCEPTION_EVIDENCE_KIND,
  SETTLEMENT_RECOVERY_EVIDENCE_KIND,
} from './constants.ts';
import type { SettlementException, SettlementExceptionEvidenceRef } from './types.ts';

/** Simulation certificate handle aligned with SFF AtlasSettlementCertificate fields. */
export type SettlementCertificateBinding = {
  readonly objectId: string;
  readonly capsuleCommitmentId: string;
  readonly certificateDigest: string;
  readonly issuedAt: string;
  readonly atlasProfile: 'SIMULATION';
};

export function sealSettlementException(
  vault: EvidenceVault,
  clock: Clock,
  exception: SettlementException,
): SettlementExceptionEvidenceRef {
  const sealed = vault.seal(SETTLEMENT_EXCEPTION_EVIDENCE_KIND, {
    exceptionId: exception.exceptionId,
    operationId: exception.settlementInstruction.operationId,
    failureClassification: exception.failureClassification,
    recoveryState: exception.recoveryState,
    sealedAt: clock.now(),
    financialExposure: exception.financialExposure,
    lastConfirmedState: exception.lastConfirmedState,
  });
  return Object.freeze({
    evidenceId: sealed.evidenceId,
    kind: SETTLEMENT_EXCEPTION_EVIDENCE_KIND,
    sealedAt: clock.now(),
  });
}

export function sealRecoveryTransition(
  vault: EvidenceVault,
  clock: Clock,
  input: {
    readonly exceptionId: string;
    readonly fromState: string;
    readonly toState: string;
    readonly actor: string;
    readonly note: string;
  },
): string {
  const sealed = vault.seal(SETTLEMENT_RECOVERY_EVIDENCE_KIND, {
    ...input,
    sealedAt: clock.now(),
  });
  return sealed.evidenceId;
}

export function bindSettlementCertificate(input: {
  readonly exceptionId: string;
  readonly capsuleCommitmentId: string;
  readonly certificateDigest: string;
  readonly issuedAt: string;
}): SettlementCertificateBinding {
  return Object.freeze({
    objectId: `asc_${input.exceptionId}`,
    capsuleCommitmentId: input.capsuleCommitmentId,
    certificateDigest: input.certificateDigest,
    issuedAt: input.issuedAt,
    atlasProfile: 'SIMULATION',
  });
}