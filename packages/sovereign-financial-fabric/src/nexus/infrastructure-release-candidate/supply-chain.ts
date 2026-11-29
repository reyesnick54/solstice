import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export type NexusSdkDependencyPin = {
  readonly name: string;
  readonly version: string;
  readonly integrityDigest: string;
};

export type NexusSoftwareBillOfMaterials = {
  readonly schemaVersion: 'sunrey.nexus.sbom.v1';
  readonly generatedAt: string;
  readonly releaseComponent: 'sunrey-nexus-infrastructure-release-candidate';
  readonly directDependencies: readonly NexusSdkDependencyPin[];
  readonly upgradeProcedureRef: string;
};

export function buildNexusReleaseCandidateSbom(repoRoot: string): NexusSoftwareBillOfMaterials {
  const packages = [
    join(repoRoot, 'packages/sovereign-financial-fabric/package.json'),
    join(repoRoot, 'packages/sunrey-sdk/package.json'),
    join(repoRoot, 'packages/identity/package.json'),
    join(repoRoot, 'packages/security/package.json'),
  ];
  const directDependencies: NexusSdkDependencyPin[] = [];
  for (const pkgPath of packages) {
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { readonly name?: string; readonly version?: string };
    if (!pkg.name || !pkg.version) continue;
    const digest = createHash('sha256').update(`${pkg.name}@${pkg.version}`).digest('hex');
    directDependencies.push(
      Object.freeze({
        name: pkg.name,
        version: pkg.version,
        integrityDigest: `sha256:${digest}`,
      }),
    );
  }
  return Object.freeze({
    schemaVersion: 'sunrey.nexus.sbom.v1',
    generatedAt: new Date().toISOString(),
    releaseComponent: 'sunrey-nexus-infrastructure-release-candidate',
    directDependencies: Object.freeze(directDependencies),
    upgradeProcedureRef: 'docs/nexus/sff3-048-nexus-infrastructure-release-candidate.md#supply-chain',
  });
}