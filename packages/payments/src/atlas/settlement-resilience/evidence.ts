import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { createCorrelationBundle } from '../../../../sff-shared-foundations/src/correlation/correlation.ts';
import type { AtlasSettlementCertificate } from '../../../../sff-shared-foundations/src/objects/types.ts';
import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '../../../../sff-shared-foundations/src/version.ts';

import {
  SETTLEMENT_EXCEPTION_EVIDENCE_KIND,
  SETTLEMENT_RECOVERY_EVIDENCE_KIND,
} from './constants.ts';
import type { SettlementException, SettlementExceptionEvidenceRef } from './types.ts';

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
}): AtlasSettlementCertificate {
  const issuedAt = input.issuedAt;
  return Object.freeze({
    schema: sffObjectSchema('atlas-settlement-certificate'),
    protocolVersion: SFF_PROTOCOL_VERSION,
    objectId: `asc_${input.exceptionId}`,
    commitmentId: input.capsuleCommitmentId,
    privacyClass: 'EVIDENCE_SEALED',
    correlation: createCorrelationBundle({
      bundleId: `corr_${input.exceptionId}`,
      economicMessageId: input.exceptionId,
      userOrAgentIntentId: input.exceptionId,
      financialAuthorizationId: null,
      reservationId: null,
      executionId: input.exceptionId,
      externalSettlementId: null,
      accountingEntryIds: Object.freeze([]),
      evidenceIds: Object.freeze([input.certificateDigest]),
      finalReceiptId: null,
      createdAt: issuedAt,
      privacyClass: 'EVIDENCE_SEALED',
    }),
    replay: Object.freeze({
      nonce: input.exceptionId,
      issuedAt,
      expiresAt: new Date(Date.parse(issuedAt) + 3_600_000).toISOString(),
    }),
    createdAt: issuedAt,
    atlasProfile: 'SIMULATION',
    capsuleCommitmentId: input.capsuleCommitmentId,
    certificateDigest: input.certificateDigest,
    issuedAt,
  });
}