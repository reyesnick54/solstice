import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { reportBodyDigest } from './canonical-report.ts';
import { buildCapabilityStateProof } from './capability-state-proof.ts';
import { loadRemediationTracker } from './remediation-tracker.ts';

export const COUNSEL_PACK_SCHEMA = 'sunrey.skyrey.counsel_evidence_pack.v1' as const;

const PACK_TOPICS = [
  {
    packId: 'skyrey-native-asset-exchange',
    title: 'SkyRey Coin native asset and Exchange trading',
    capabilityIds: ['skyrey-native-asset-mainnet', 'skyrey-exchange-live-trading'],
  },
  {
    packId: 'skyrey-custody',
    title: 'SkyRey custody',
    capabilityIds: ['skyrey-custody-live'],
  },
  {
    packId: 'skyrey-civic-connectors',
    title: 'Civic institutional source connectors',
    capabilityIds: ['skyrey-civic-source-connectors'],
  },
  {
    packId: 'skyrey-integrity-api',
    title: 'Civic Integrity API paid access',
    capabilityIds: ['skyrey-integrity-api-paid-access'],
  },
  {
    packId: 'skyrey-testimony-vault',
    title: 'Threshold testimony vault',
    capabilityIds: ['skyrey-testimony-vault'],
  },
] as const;

export type CounselEvidencePack = Readonly<{
  readonly schema: typeof COUNSEL_PACK_SCHEMA;
  readonly packId: string;
  readonly title: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly capabilityIds: readonly string[];
  readonly references: readonly Readonly<{
    readonly kind: string;
    readonly path: string;
    readonly digest: string;
  }>[];
  readonly digest: string;
}>;

export function buildCounselPacks(repoRoot: string): readonly CounselEvidencePack[] {
  const tracker = loadRemediationTracker(repoRoot);
  const capabilityProof = buildCapabilityStateProof();
  const trackerBody = {
    schema: tracker.schema,
    updatedAtUtc: tracker.updatedAtUtc,
    findings: tracker.findings,
    acceptedRisks: tracker.acceptedRisks,
  };

  const sharedRefs = [
    Object.freeze({
      kind: 'adr',
      path: 'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md',
      digest: reportBodyDigest({ path: 'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md' }),
    }),
    Object.freeze({
      kind: 'remediation_tracker',
      path: 'docs/assurance/skyrey-remediation-tracker.json',
      digest: reportBodyDigest(trackerBody),
    }),
    Object.freeze({
      kind: 'capability_state_proof',
      path: 'derived',
      digest: capabilityProof.digest,
    }),
  ];

  const packs = PACK_TOPICS.map((topic) => {
    const body = {
      schema: COUNSEL_PACK_SCHEMA,
      packId: topic.packId,
      title: topic.title,
      legalReviewState: 'RESEARCH_REQUIRED' as const,
      capabilityIds: topic.capabilityIds,
      references: sharedRefs,
    };
    return Object.freeze({
      ...body,
      digest: reportBodyDigest(body),
    });
  });

  return Object.freeze(packs);
}

export function writeCounselPacks(repoRoot: string, packs: readonly CounselEvidencePack[]): readonly string[] {
  const written: string[] = [];
  const dir = join(repoRoot, 'docs/assurance/counsel-packs');
  mkdirSync(dir, { recursive: true });
  for (const pack of packs) {
    const rel = `docs/assurance/counsel-packs/${pack.packId}.json`;
    writeFileSync(join(repoRoot, rel), `${JSON.stringify(pack, null, 2)}\n`, 'utf8');
    written.push(rel);
  }
  return Object.freeze(written);
}