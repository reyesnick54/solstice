import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { bindReconciliationToSettlementCertificate } from '../../../sunrey-chain/src/atlas/reconciliation-mesh/certificate.ts';
import type { ReconciliationRunReport } from '../../../sunrey-chain/src/atlas/reconciliation-mesh/types.ts';

export type OnRampAtlasBinding = {
  readonly capsuleCommitmentId: string;
  readonly certificateDigest: string;
  readonly reconciliationRunId: string;
  readonly grantsFinancialEffect: false;
};

export function bindOnRampToAtlasReconciliation(input: {
  readonly institutionId: string;
  readonly purchaseId: string;
  readonly capsuleCommitmentId: string;
  readonly now: UtcInstant;
}): OnRampAtlasBinding {
  const metricsDigest = createHash('sha256')
    .update(`${input.purchaseId}:${input.capsuleCommitmentId}`)
    .digest('hex');
  const report: ReconciliationRunReport = Object.freeze({
    runId: `onramp_${input.purchaseId}`,
    institutionId: input.institutionId,
    mode: 'INCREMENTAL',
    profileId: 'prism_native_onramp_sim',
    startedAt: input.now,
    completedAt: input.now,
    matches: Object.freeze([]),
    unmatchedExposureMinor: 0n,
    openDiscrepancyCount: 0,
    metricsDigest,
    settlementCertificateDigest: null,
  });
  const certificate = bindReconciliationToSettlementCertificate(report, input.now);
  return Object.freeze({
    capsuleCommitmentId: input.capsuleCommitmentId,
    certificateDigest: certificate.certificateDigest,
    reconciliationRunId: report.runId,
    grantsFinancialEffect: false,
  });
}