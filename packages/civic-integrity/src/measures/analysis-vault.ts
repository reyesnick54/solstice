import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import { civicRecordDigest } from '../codec/hash.ts';

export const CIP_MEASURE_ANALYSIS_VAULT_KIND = 'CIP_MEASURE_ANALYSIS' as const;

export type MeasureAnalysisSeal = {
  readonly schemaVersion: 'cip.measure_analysis.v1';
  readonly label: 'analysis';
  readonly lensVersion: string;
  readonly seed: string;
  readonly snapshotDigest: string;
  readonly analysisDigest: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export function digestMeasureAnalysisPayload(payload: Record<string, unknown>): string {
  return civicRecordDigest('sunrey/civic/measure_analysis/v1', payload);
}

export function sealMeasureAnalysis(
  vault: EvidenceVault,
  input: Omit<MeasureAnalysisSeal, 'schemaVersion' | 'legalReviewState'>,
): string {
  const payload: MeasureAnalysisSeal = Object.freeze({
    schemaVersion: 'cip.measure_analysis.v1',
    label: 'analysis',
    ...input,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
  const record = vault.seal(CIP_MEASURE_ANALYSIS_VAULT_KIND, payload);
  return record.recordSha256;
}

export function fixtureMeasureAnalysisVault(): EvidenceVault {
  return new EvidenceVault(new FrozenClock(asUtcInstant('2026-04-16T00:00:00.000Z')));
}