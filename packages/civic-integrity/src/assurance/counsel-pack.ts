import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LIVE_CAPABILITY_REGISTRY } from '@solstice/config';

import { digestCanonical, relRepoPath, repoRootFrom, sha256FileHex } from './canonical.ts';

export const COUNSEL_PACK_SCHEMA = 'sunrey.skyrey.counsel_pack.v1' as const;

const SKYREY_INVARIANTS = Object.freeze([
  { id: 'I1', summary: 'No coin amount, emission, reward, fee, bond, price or instrument from civic scores or measures.' },
  { id: 'I2', summary: 'Subjects are public institutions only; never natural persons as civic subjects.' },
  { id: 'I3', summary: 'No storage or derivation linking a person’s identity to ballots or rewards.' },
  { id: 'I4', summary: 'No SunRey composite ranking of institutions from civic outputs.' },
  { id: 'I5', summary: 'Only the verification gate changes claim status after intake; GateDecision is gate-only.' },
  { id: 'I6', summary: 'Append-only, reproducible civic graph and records as-of any canonical UTC instant.' },
  { id: 'I7', summary: 'Every subject has a structured right of reply through the same gate.' },
]);

const COUNSEL_ADR_REFS = Object.freeze([
  'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md',
  'docs/architecture/adr/ADR-0055-skyrey-wave7-privacy-plane.md',
  'docs/architecture/adr/ADR-0057-skyrey-civic-api-platform.md',
  'docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md',
]);

const POSTURE_FLAGS = Object.freeze([
  { name: 'PUBLICATION_ENABLED', location: 'packages/civic-integrity/src/measures/board/types.ts', expected: false },
  { name: 'TESTIMONY_VAULT_ENABLED', location: 'packages/civic-integrity/src/testimony/flags.ts', expected: false },
]);

export type CounselEvidencePack = {
  readonly schema: typeof COUNSEL_PACK_SCHEMA;
  readonly packId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly invariants: typeof SKYREY_INVARIANTS;
  readonly skyreyCapabilities: readonly {
    readonly id: string;
    readonly status: string;
    readonly fundsClass: string;
    readonly owner: string;
  }[];
  readonly architectureRefs: readonly { readonly path: string; readonly sha256: string }[];
  readonly postureFlags: typeof POSTURE_FLAGS;
  readonly activationNotice: string;
  readonly limits: readonly string[];
  readonly packDigest: string;
};

function skyreyCapabilityRows(): CounselEvidencePack['skyreyCapabilities'] {
  return Object.freeze(
    LIVE_CAPABILITY_REGISTRY.filter((cap) => cap.id.startsWith('skyrey-'))
      .map((cap) =>
        Object.freeze({
          id: cap.id,
          status: cap.status,
          fundsClass: cap.fundsClass,
          owner: cap.owner,
        }),
      )
      .sort((a, b) => a.id.localeCompare(b.id, 'en')),
  );
}

export function buildCounselEvidencePack(input: {
  readonly repoRoot: string;
  readonly packId?: string;
}): CounselEvidencePack {
  const packId = input.packId ?? 'skyrey-counsel-simulation-v1';
  const architectureRefs = Object.freeze(
    COUNSEL_ADR_REFS.map((path) =>
      Object.freeze({
        path,
        sha256: sha256FileHex(join(input.repoRoot, path)),
      }),
    ).sort((a, b) => a.path.localeCompare(b.path, 'en')),
  );

  const body = {
    schema: COUNSEL_PACK_SCHEMA,
    packId,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    invariants: SKYREY_INVARIANTS,
    skyreyCapabilities: skyreyCapabilityRows(),
    architectureRefs,
    postureFlags: POSTURE_FLAGS,
    activationNotice:
      'This pack is engineering evidence for counsel review. It does not activate live SkyRey capabilities, enable testimony, publish measures, or confirm regulatory permissibility.',
    limits: Object.freeze([
      'No row in this repository is CONFIRMED_BY_COUNSEL.',
      'Simulation and testnet artifacts only; customer-funds SkyRey capabilities remain LICENSE_REQUIRED.',
      'Right-of-reply uses a separate simulation store from the integrity-read catalog (Wave 9 known limit).',
    ]),
  };

  const packDigest = digestCanonical(body);
  return Object.freeze({ ...body, packDigest });
}

export function defaultCounselPackRepoRoot(): string {
  return repoRootFrom(import.meta.url);
}

export function readCounselPackManifest(repoRoot: string, outDir: string): {
  readonly pack: CounselEvidencePack;
  readonly manifestPath: string;
} {
  const manifestPath = join(outDir, 'counsel-pack.json');
  const pack = JSON.parse(readFileSync(manifestPath, 'utf8')) as CounselEvidencePack;
  return { pack, manifestPath: relRepoPath(repoRoot, manifestPath) };
}