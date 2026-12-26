import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { canonicalJson } from '@solstice/evidence';

import { buildCounselEvidencePack } from './counsel-pack.ts';
import { digestCanonical, sha256FileHex } from './canonical.ts';
import { buildSkyreyCryptoInventory } from './crypto-inventory.ts';

export const AUDIT_PACKAGE_SCHEMA = 'sunrey.skyrey.audit_package.v1' as const;

export const SCOPE_INDEX = Object.freeze([
  {
    id: 'API_PLATFORM',
    label: 'Wave 9 civic API platform and OpenAPI contracts',
    paths: Object.freeze([
      'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
      'docs/architecture/adr/ADR-0057-skyrey-civic-api-platform.md',
      'api/sunrey-integrity-v1.openapi.yaml',
      'api/sunrey-verification-v1.openapi.yaml',
      'api/sunrey-civic-events-v1.asyncapi.yaml',
      'api/sunrey-chain-v1.openapi.yaml',
      'tests/conformance/civic-api/latest-report.json',
    ]),
  },
  {
    id: 'CRYPTOGRAPHY',
    label: 'Civic cryptography inventory and chain crypto docs',
    paths: Object.freeze([
      'docs/security/cryptographic-inventory.json',
      'docs/architecture/adr/ADR-0054-skyrey-open-source-components.md',
      'docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md',
    ]),
  },
  {
    id: 'TESTIMONY_VAULT',
    label: 'Wave 10 testimony vault simulation (disabled)',
    paths: Object.freeze([
      'docs/architecture/SKYREY_WAVE10_TESTIMONY_VAULT.md',
      'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md',
    ]),
  },
  {
    id: 'ASSURANCE',
    label: 'External audit findings and threat register',
    paths: Object.freeze([
      'docs/assurance/skyrey-findings.json',
      'docs/assurance/skyrey-threat-register.json',
      'docs/audit/finding-lifecycle.md',
    ]),
  },
] as const);

const GENERATED_ARTIFACTS = Object.freeze([
  'crypto-inventory.json',
  'counsel-pack.json',
  'sbom.cdx.json',
]);

export type SkyreyAuditPackageManifest = {
  readonly schema: typeof AUDIT_PACKAGE_SCHEMA;
  readonly packId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly scopeIndex: typeof SCOPE_INDEX;
  readonly artifacts: readonly { readonly path: string; readonly sha256: string; readonly kind: 'source' | 'generated' }[];
  readonly activationNotice: string;
  readonly packageDigest: string;
  readonly runMetadata?: {
    readonly builtAtUtc: string;
    readonly sourceCommit: string;
  };
};

function stableRepoArtifacts(repoRoot: string): readonly { readonly rel: string; readonly sha256: string }[] {
  const rows: { rel: string; sha256: string }[] = [];
  for (const area of SCOPE_INDEX) {
    for (const rel of area.paths) {
      const abs = join(repoRoot, rel);
      if (!existsSync(abs)) {
        throw new Error(`audit package source missing: ${rel}`);
      }
      rows.push({ rel, sha256: sha256FileHex(abs) });
    }
  }
  return Object.freeze(rows.sort((a, b) => a.rel.localeCompare(b.rel, 'en')));
}

export function buildSkyreyAuditPackageManifest(input: {
  readonly repoRoot: string;
  readonly packId?: string;
  readonly outDir: string;
  readonly builtAtUtc?: string;
  readonly sourceCommit?: string;
}): SkyreyAuditPackageManifest {
  const packId = input.packId ?? 'skyrey-external-audit-v1';
  const sourceArtifacts = stableRepoArtifacts(input.repoRoot).map((row) =>
    Object.freeze({
      path: `sources/${row.rel}`,
      sha256: row.sha256,
      kind: 'source' as const,
    }),
  );

  const generated = GENERATED_ARTIFACTS.map((name) => {
    const abs = join(input.outDir, name);
    return Object.freeze({
      path: name,
      sha256: sha256FileHex(abs),
      kind: 'generated' as const,
    });
  });

  const artifacts = Object.freeze([...sourceArtifacts, ...generated].sort((a, b) => a.path.localeCompare(b.path, 'en')));

  const bodyWithoutDigest = {
    schema: AUDIT_PACKAGE_SCHEMA,
    packId,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    scopeIndex: SCOPE_INDEX,
    artifacts,
    activationNotice:
      'Engineering audit bundle for external reviewers. Does not activate SkyRey capabilities, testimony, or publication.',
  };

  const packageDigest = digestCanonical(bodyWithoutDigest);
  const runMetadata =
    input.builtAtUtc && input.sourceCommit
      ? Object.freeze({ builtAtUtc: input.builtAtUtc, sourceCommit: input.sourceCommit })
      : undefined;

  return Object.freeze({
    ...bodyWithoutDigest,
    packageDigest,
    ...(runMetadata ? { runMetadata } : {}),
  });
}

export function writeSkyreyAuditPackage(input: {
  readonly repoRoot: string;
  readonly outDir: string;
  readonly packId?: string;
  readonly buildSbom: (repoRoot: string) => unknown;
  readonly builtAtUtc?: string;
  readonly sourceCommit?: string;
}): SkyreyAuditPackageManifest {
  mkdirSync(input.outDir, { recursive: true });
  const sourcesDir = join(input.outDir, 'sources');
  mkdirSync(sourcesDir, { recursive: true });

  for (const area of SCOPE_INDEX) {
    for (const rel of area.paths) {
      const src = join(input.repoRoot, rel);
      const dest = join(sourcesDir, rel);
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
    }
  }

  const crypto = buildSkyreyCryptoInventory({ repoRoot: input.repoRoot, packId: `${input.packId ?? 'skyrey-external-audit-v1'}-crypto` });
  writeFileSync(join(input.outDir, 'crypto-inventory.json'), `${canonicalJson(crypto)}\n`);

  const counsel = buildCounselEvidencePack({ repoRoot: input.repoRoot });
  writeFileSync(join(input.outDir, 'counsel-pack.json'), `${canonicalJson(counsel)}\n`);

  const sbom = input.buildSbom(input.repoRoot);
  writeFileSync(join(input.outDir, 'sbom.cdx.json'), `${JSON.stringify(sbom, null, 2)}\n`);

  const manifest = buildSkyreyAuditPackageManifest({
    repoRoot: input.repoRoot,
    packId: input.packId,
    outDir: input.outDir,
    builtAtUtc: input.builtAtUtc,
    sourceCommit: input.sourceCommit,
  });
  writeFileSync(join(input.outDir, 'manifest.json'), `${canonicalJson(manifest)}\n`);
  return manifest;
}
