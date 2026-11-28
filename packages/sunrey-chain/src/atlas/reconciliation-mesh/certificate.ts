import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';

import type { ReconciliationRunReport } from './types.ts';

export type AtlasSettlementCertificateBinding = {
  readonly schema: 'sunrey.atlas-settlement-certificate.v1';
  readonly atlasProfile: 'SIMULATION';
  readonly institutionId: string;
  readonly runId: string;
  readonly capsuleCommitmentId: string;
  readonly certificateDigest: string;
  readonly issuedAt: UtcInstant;
  readonly reconciliationEvidenceDigest: string;
  readonly grantsFinancialEffect: false;
};

export function bindReconciliationToSettlementCertificate(
  report: ReconciliationRunReport,
  issuedAt: UtcInstant,
): AtlasSettlementCertificateBinding {
  const capsuleCommitmentId = createHash('sha256')
    .update(`${report.institutionId}:${report.runId}:${report.metricsDigest}`)
    .digest('hex');
  const certificateDigest = createHash('sha256')
    .update(
      JSON.stringify({
        institutionId: report.institutionId,
        runId: report.runId,
        unmatchedExposureMinor: report.unmatchedExposureMinor.toString(),
        openDiscrepancyCount: report.openDiscrepancyCount,
        capsuleCommitmentId,
      }),
    )
    .digest('hex');
  return Object.freeze({
    schema: 'sunrey.atlas-settlement-certificate.v1',
    atlasProfile: 'SIMULATION',
    institutionId: report.institutionId,
    runId: report.runId,
    capsuleCommitmentId,
    certificateDigest,
    issuedAt,
    reconciliationEvidenceDigest: report.metricsDigest,
    grantsFinancialEffect: false,
  });
}