import { PQC_LIBRARY_SELECTION } from '@solstice/security';

export type PqExperimentTier =
  | 'STANDARDS_BASED_IMPLEMENTATION'
  | 'EXPERIMENTAL_INTEGRATION'
  | 'INTEROPERABILITY_TESTED'
  | 'INDEPENDENTLY_REVIEWED'
  | 'PRODUCTION_QUALIFIED';

export type PqExperimentRecord = {
  readonly algorithmId: string;
  readonly library: string;
  readonly version: string;
  readonly tier: PqExperimentTier;
  readonly sandboxOnly: boolean;
  readonly claim: string;
};

export const PQC_SANDBOX_EXPERIMENTS: readonly PqExperimentRecord[] = Object.freeze([
  {
    algorithmId: 'ML_KEM_768_V1',
    library: PQC_LIBRARY_SELECTION.selectedProvider.name,
    version: PQC_LIBRARY_SELECTION.selectedProvider.version,
    tier: 'STANDARDS_BASED_IMPLEMENTATION',
    sandboxOnly: true,
    claim: 'FIPS 203 ML-KEM development/testnet; not production-qualified',
  },
  {
    algorithmId: 'ML_DSA_65_V1',
    library: PQC_LIBRARY_SELECTION.selectedProvider.name,
    version: PQC_LIBRARY_SELECTION.selectedProvider.version,
    tier: 'STANDARDS_BASED_IMPLEMENTATION',
    sandboxOnly: true,
    claim: 'FIPS 204 ML-DSA hybrid rehearsal; not production-qualified',
  },
  {
    algorithmId: 'SLH_DSA_SHA2_128S_V1',
    library: PQC_LIBRARY_SELECTION.selectedProvider.name,
    version: PQC_LIBRARY_SELECTION.selectedProvider.version,
    tier: 'EXPERIMENTAL_INTEGRATION',
    sandboxOnly: true,
    claim: 'FIPS 205 SLH-DSA diversification path; not default consensus',
  },
  {
    algorithmId: 'SIMULATION-ML-DSA-65',
    library: 'packages/security/src/pq-simulation-provider.ts',
    version: 'simulation',
    tier: 'EXPERIMENTAL_INTEGRATION',
    sandboxOnly: true,
    claim: 'Labeled NOT standardized NIST algorithms',
  },
]);

export function noFalseProductionPqClaims(): boolean {
  return PQC_SANDBOX_EXPERIMENTS.every(
    (row) => row.tier !== 'PRODUCTION_QUALIFIED' && row.sandboxOnly,
  );
}