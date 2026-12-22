import { claimEngineBindingDigest } from '../codec/hash.ts';

export type ClaimEngineBindingVersions = Readonly<{
  readonly modelId: string;
  readonly modelVersion: string;
  readonly promptTemplateVersion: string;
  readonly segmenterVersion: string;
  readonly normalizerVersion: string;
  readonly calibrationTableVersion: string;
  readonly goldSetVersion: string;
}>;

export const WAVE5_FIXTURE_BINDING_VERSIONS: ClaimEngineBindingVersions = Object.freeze({
  modelId: 'cip.fixture.claim-extractor.v1',
  modelVersion: '1.0.0',
  promptTemplateVersion: 'cip.prompt.claim_proposal.v1',
  segmenterVersion: 'cip.segmenter.canonical-spans.v1',
  normalizerVersion: 'cip.normalizer.whitespace.v1',
  calibrationTableVersion: 'cip.calibration.abstention.wave5-fixture.v1',
  goldSetVersion: 'cip.goldset.wave5-fixture.v1',
});

export function digestClaimEngineBinding(binding: ClaimEngineBindingVersions): string {
  return claimEngineBindingDigest(binding);
}