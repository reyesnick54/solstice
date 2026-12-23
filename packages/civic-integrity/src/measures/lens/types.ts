import type { EvidenceWeightTable } from '../evidence-weights.ts';

export type LensAlgorithmId = 'BAYES_C2G_V1' | 'BOOTSTRAP_C2G_V1';

export type LensCommitmentWeighting = 'EQUAL';

export type BayesC2gLensParameters = Readonly<{
  readonly kind: 'BAYES_C2G_V1';
  readonly alpha0: bigint;
  readonly beta0: bigint;
  readonly s0Q32: bigint;
  readonly drawCount: number;
  readonly graceDays: number;
  readonly commitmentWeighting: LensCommitmentWeighting;
  readonly crossDomainAggregation: false;
}>;

export type BootstrapC2gLensParameters = Readonly<{
  readonly kind: 'BOOTSTRAP_C2G_V1';
  readonly bootstrapB: number;
  readonly commitmentWeighting: LensCommitmentWeighting;
  readonly crossDomainAggregation: false;
}>;

export type LensParameters = BayesC2gLensParameters | BootstrapC2gLensParameters;

export type ApprovedLensSpec = Readonly<{
  readonly lensId: string;
  readonly lensVersion: string;
  readonly algorithm: LensAlgorithmId;
  readonly parameters: LensParameters;
  readonly evidenceWeights: EvidenceWeightTable;
  readonly parameterSetId: string;
  readonly approvalDecisionRef: string;
}>;
