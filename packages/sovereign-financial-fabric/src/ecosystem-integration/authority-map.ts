import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type SovereignAuthorityMapEntry = {
  readonly id: string;
  readonly authority: string;
  readonly role: string;
  readonly owner: string;
  readonly authoritativePath: string;
  readonly unique: boolean;
};

export type SovereignAuthorityMapSnapshot = {
  readonly schemaVersion: number;
  readonly sff3Reference: 'SFF3-053';
  readonly authorities: readonly SovereignAuthorityMapEntry[];
  readonly forbiddenParallelPackages: readonly string[];
};

const FORBIDDEN_PARALLEL = Object.freeze([
  'packages/sovereign-ecosystem',
  'packages/ecosystem-integration',
  'packages/universal-ecosystem',
  'packages/sff3-ledger',
]);

export function loadCanonicalAuthorityMap(repoRoot: string): SovereignAuthorityMapSnapshot {
  const path = join(repoRoot, 'docs/architecture/sff-3.0/authority-ownership-map.json');
  const raw = JSON.parse(readFileSync(path, 'utf8')) as {
    schemaVersion: number;
    authorities: SovereignAuthorityMapEntry[];
    forbiddenParallelPackages?: string[];
  };
  return Object.freeze({
    schemaVersion: raw.schemaVersion,
    sff3Reference: 'SFF3-053',
    authorities: Object.freeze(
      raw.authorities.map((a) =>
        Object.freeze({
          id: a.id,
          authority: a.authority,
          role: a.role,
          owner: a.owner,
          authoritativePath: a.authoritativePath,
          unique: a.unique,
        }),
      ),
    ),
    forbiddenParallelPackages: Object.freeze([
      ...FORBIDDEN_PARALLEL,
      ...(raw.forbiddenParallelPackages ?? []),
    ]),
  });
}