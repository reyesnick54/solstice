export type CivicSbomComponent = Readonly<{
  readonly type: string;
  readonly name: string;
  readonly version: string;
  readonly purl: string;
}>;

export type CivicCycloneDxSbom = Readonly<{
  readonly bomFormat: string;
  readonly specVersion: string;
  readonly components: readonly CivicSbomComponent[];
}>;

export const CIVIC_SBOM_ROOTS: readonly string[];
export const CIVIC_SBOM_CRATES: readonly string[];
export function buildCivicCycloneDxSbom(repoRoot?: string): CivicCycloneDxSbom;
