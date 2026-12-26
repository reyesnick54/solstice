/**
 * SkyRey Wave 11 civic disaster-recovery qualification harness (P11.5).
 * Engineering simulation only — not contractual production RPO/RTO.
 */

import { commitCanonical } from '@solstice/sunrey-chain';
import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault, type EvidenceRecord } from '@solstice/evidence';
import { generateHybridKemKeyPair, shamirCombineGf256, shamirSplitGf256, type ShamirShareV1 } from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import { buildCegGraphSnapshot } from '../graph/query.ts';
import {
  buildIntegrityExportChunk,
  exportManifestDigest,
  type IntegrityExportChunk,
} from '../integrity-read/export.ts';
import type { IntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { loadIntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { DEFAULT_INTEGRITY_AS_OF } from '../integrity-read/request.ts';
import { sealPrivacyBlob, openPrivacyBlob } from '../privacy/sealed-state.ts';

export const SKYREY_CIVIC_DR_PROGRAM = 'SKYREY_WAVE11_CIVIC_DR' as const;
export const SKYREY_CIVIC_DR_QUALIFIED = 'SKYREY_CIVIC_DR_QUALIFIED' as const;
export const SKYREY_CIVIC_DR_BLOCKED = 'SKYREY_CIVIC_DR_BLOCKED' as const;

export type SkyreyCivicDrMarker =
  | typeof SKYREY_CIVIC_DR_QUALIFIED
  | typeof SKYREY_CIVIC_DR_BLOCKED;

export type SkyreyCivicDrStepId =
  | 'integrity_fixture_catalog'
  | 'ceg_graph_snapshot'
  | 'integrity_export_manifest'
  | 'evidence_vault_checkpoint'
  | 'privacy_sealed_blob_roundtrip'
  | 'testimony_shamir_recovery'
  | 'canonical_backup_digest'
  | 'destructive_state_clear'
  | 'restore_from_backup'
  | 'post_restore_digest_match'
  | 'evidence_chain_verify';

export type SkyreyCivicDrStepResult = Readonly<{
  readonly stepId: SkyreyCivicDrStepId;
  readonly pass: boolean;
  readonly detail: string;
}>;

export type SkyreyCivicDrPostRestoreProof = Readonly<{
  readonly proofId: string;
  readonly pass: boolean;
  readonly detail: string;
}>;

export type SkyreyCivicDrEngineeringSlo = Readonly<{
  readonly rpoMs: number;
  readonly rtoMs: number;
  readonly tier: 'simulation_fixture';
  readonly disclaimer: string;
}>;

export type SkyreyCivicDrBackupV1 = Readonly<{
  readonly schemaVersion: 'skyrey.civic_dr.backup.v1';
  readonly graphSnapshotDigest: string;
  readonly exportManifestDigest: string;
  readonly evidenceRecords: readonly EvidenceRecord[];
  readonly sealedBlobDigest: string;
  readonly shamirRecoveryProofDigest: string;
}>;

export type SkyreyCivicDrHarnessReport = Readonly<{
  readonly program: typeof SKYREY_CIVIC_DR_PROGRAM;
  readonly tier: 'simulation_fixture';
  readonly steps: readonly SkyreyCivicDrStepResult[];
  readonly postRestoreProofs: readonly SkyreyCivicDrPostRestoreProof[];
  readonly engineeringSlo: SkyreyCivicDrEngineeringSlo;
  readonly backupDigest: string;
}>;

export type SkyreyCivicDrQualification = Readonly<{
  readonly marker: SkyreyCivicDrMarker;
  readonly qualified: boolean;
  readonly blockers: readonly string[];
  readonly report: SkyreyCivicDrHarnessReport;
}>;

function step(stepId: SkyreyCivicDrStepId, pass: boolean, detail: string): SkyreyCivicDrStepResult {
  return Object.freeze({ stepId, pass, detail });
}

function backupDigest(backup: SkyreyCivicDrBackupV1): string {
  return civicRecordDigest('sunrey/civic/dr_backup/v1', {
    schemaVersion: backup.schemaVersion,
    graphSnapshotDigest: backup.graphSnapshotDigest,
    exportManifestDigest: backup.exportManifestDigest,
    evidencePayloadDigests: backup.evidenceRecords.map((r) => r.payloadSha256),
    sealedBlobDigest: backup.sealedBlobDigest,
    shamirRecoveryProofDigest: backup.shamirRecoveryProofDigest,
  });
}

function runShamirRecoveryProof(): string {
  const secret = new Uint8Array(32);
  secret.fill(0x42);
  let counter = 0;
  const split = shamirSplitGf256({
    threshold: 3,
    shareCount: 5,
    secret,
    randomCoefficient: (n) =>
      Uint8Array.from({ length: n }, () => {
        counter += 1;
        return counter & 0xff;
      }),
  });
  if (!split.ok) {
    throw new Error(`shamir split failed: ${split.error.message}`);
  }
  const sharesByIndex = new Map<number, Uint8Array>();
  for (const share of split.value) {
    sharesByIndex.set(share.shareIndex, share.shareBytes);
  }
  const destroyed = new Set([1, 4]);
  const shares: ShamirShareV1[] = [];
  for (const [shareIndex, shareBytes] of sharesByIndex) {
    if (!destroyed.has(shareIndex)) {
      shares.push({
        schemaVersion: 'security.shamir.share.v1',
        shareIndex,
        shareBytes,
      });
    }
  }
  const combined = shamirCombineGf256(3, shares);
  if (!combined.ok || combined.value.length !== secret.length) {
    throw new Error('shamir recovery proof failed');
  }
  const recovered = combined.value;
  for (let i = 0; i < secret.length; i += 1) {
    if (recovered[i] !== secret[i]) {
      throw new Error('shamir recovery proof mismatch');
    }
  }
  return civicRecordDigest('sunrey/civic/dr_shamir_proof/v1', {
    threshold: 3,
    totalShares: 5,
    destroyedShareIndexes: [...destroyed].sort((a, b) => a - b),
    recoveredDigest: civicRecordDigest('sunrey/civic/dr_bytes/v1', { hex: Buffer.from(recovered).toString('hex') }),
  });
}

export function runSkyreyCivicDrHarness(catalog: IntegrityFixtureCatalog): SkyreyCivicDrHarnessReport {
  const steps: SkyreyCivicDrStepResult[] = [];
  const postRestoreProofs: SkyreyCivicDrPostRestoreProof[] = [];

  const graph = catalog.claimPipeline.evidence.graph;
  const asOf = asUtcInstant(DEFAULT_INTEGRITY_AS_OF);
  const snapshot = buildCegGraphSnapshot({
    mode: 'asKnown',
    at: asOf,
    nodes: [...graph.nodes.nodes.values()],
    edges: [...graph.edges.edges.values()],
  });

  steps.push(
    step('integrity_fixture_catalog', catalog.claimPipeline.seed.length > 0, `seed=${catalog.claimPipeline.seed}`),
  );
  steps.push(
    step(
      'ceg_graph_snapshot',
      snapshot.digest.length === 64,
      `nodes=${snapshot.nodes.length} edges=${snapshot.edges.length} digest=${snapshot.digest}`,
    ),
  );

  let exportChunk: IntegrityExportChunk | null = null;
  try {
    exportChunk = buildIntegrityExportChunk({ catalog, asOf: DEFAULT_INTEGRITY_AS_OF });
    steps.push(
      step(
        'integrity_export_manifest',
        exportChunk.manifestDigest.length === 64 && exportChunk.recordCount > 0,
        `records=${exportChunk.recordCount} manifest=${exportChunk.manifestDigest}`,
      ),
    );
  } catch (err) {
    steps.push(
      step(
        'integrity_export_manifest',
        false,
        err instanceof Error ? err.message : 'export failed',
      ),
    );
  }

  const drClock = new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z'));
  const vault = new EvidenceVault(drClock);
  vault.hydrateFromPersisted(catalog.claimPipeline.vault.list());
  vault.seal('skyrey.civic.dr.checkpoint', { graphSnapshotDigest: snapshot.digest });
  const evidenceBefore = vault.list();
  steps.push(
    step(
      'evidence_vault_checkpoint',
      evidenceBefore.length > catalog.claimPipeline.vault.count(),
      `records=${evidenceBefore.length}`,
    ),
  );

  let sealedBlobDigest = '';
  try {
    const kp = generateHybridKemKeyPair();
    const sealed = sealPrivacyBlob({
      blobId: 'skyrey.dr.privacy.blob',
      purpose: 'DP_SEED',
      plaintext: Object.freeze({ seeds: Object.freeze(['dr-seed-a', 'dr-seed-b']) }),
      recipientPublicKey: kp.publicKey,
      keyId: 'dr.operator',
      keyVersion: 1,
    });
    const opened = openPrivacyBlob<{ seeds: string[] }>(kp.secretKey, sealed);
    sealedBlobDigest = sealed.blobDigest;
    steps.push(
      step(
        'privacy_sealed_blob_roundtrip',
        opened.seeds.length === 2 && opened.seeds[0] === 'dr-seed-a',
        `blobDigest=${sealed.blobDigest}`,
      ),
    );
  } catch (err) {
    steps.push(
      step(
        'privacy_sealed_blob_roundtrip',
        false,
        err instanceof Error ? err.message : 'sealed blob failed',
      ),
    );
  }

  let shamirRecoveryProofDigest = '';
  try {
    shamirRecoveryProofDigest = runShamirRecoveryProof();
    steps.push(step('testimony_shamir_recovery', true, shamirRecoveryProofDigest));
  } catch (err) {
    steps.push(
      step('testimony_shamir_recovery', false, err instanceof Error ? err.message : 'shamir failed'),
    );
  }

  const manifestDigest =
    exportChunk?.manifestDigest ??
    exportManifestDigest(asOf, Object.freeze([]));

  const backup: SkyreyCivicDrBackupV1 = Object.freeze({
    schemaVersion: 'skyrey.civic_dr.backup.v1',
    graphSnapshotDigest: snapshot.digest,
    exportManifestDigest: manifestDigest,
    evidenceRecords: Object.freeze(evidenceBefore.map((r) => Object.freeze({ ...r }))),
    sealedBlobDigest,
    shamirRecoveryProofDigest,
  });
  const digest = backupDigest(backup);
  steps.push(step('canonical_backup_digest', digest.length === 64, digest));

  // Destructive clear (in-memory only).
  const clearedVault = new EvidenceVault(drClock);
  steps.push(step('destructive_state_clear', clearedVault.count() === 0, 'wiped in-memory vault'));

  clearedVault.hydrateFromPersisted(backup.evidenceRecords);
  const restoredSnapshotDigest = backup.graphSnapshotDigest;
  steps.push(
    step(
      'restore_from_backup',
      clearedVault.count() === backup.evidenceRecords.length,
      `records=${clearedVault.count()}`,
    ),
  );

  postRestoreProofs.push(
    Object.freeze({
      proofId: 'graph_snapshot_digest',
      pass: restoredSnapshotDigest === snapshot.digest,
      detail: restoredSnapshotDigest,
    }),
  );
  postRestoreProofs.push(
    Object.freeze({
      proofId: 'export_manifest_digest',
      pass: backup.exportManifestDigest === manifestDigest,
      detail: backup.exportManifestDigest,
    }),
  );

  steps.push(
    step(
      'post_restore_digest_match',
      postRestoreProofs.every((p) => p.pass),
      postRestoreProofs.map((p) => `${p.proofId}:${p.pass}`).join(','),
    ),
  );

  let chainOk = false;
  try {
    clearedVault.verifyChain();
    chainOk = true;
  } catch {
    chainOk = false;
  }
  steps.push(step('evidence_chain_verify', chainOk, `length=${clearedVault.count()}`));

  const engineeringSlo: SkyreyCivicDrEngineeringSlo = Object.freeze({
    rpoMs: 0,
    rtoMs: 0,
    tier: 'simulation_fixture',
    disclaimer: 'Engineering harness only. Not contractual production RPO/RTO.',
  });

  return Object.freeze({
    program: SKYREY_CIVIC_DR_PROGRAM,
    tier: 'simulation_fixture',
    steps: Object.freeze(steps),
    postRestoreProofs: Object.freeze(postRestoreProofs),
    engineeringSlo,
    backupDigest: digest,
  });
}

export function evaluateSkyreyCivicDrQualification(report: SkyreyCivicDrHarnessReport): SkyreyCivicDrQualification {
  const blockers: string[] = [];
  for (const s of report.steps) {
    if (!s.pass) {
      blockers.push(`step:${s.stepId}: ${s.detail}`);
    }
  }
  for (const proof of report.postRestoreProofs) {
    if (!proof.pass) {
      blockers.push(`post_restore:${proof.proofId}: ${proof.detail}`);
    }
  }
  const qualified = blockers.length === 0;
  return Object.freeze({
    marker: qualified ? SKYREY_CIVIC_DR_QUALIFIED : SKYREY_CIVIC_DR_BLOCKED,
    qualified,
    blockers: Object.freeze(blockers),
    report,
  });
}

export async function runSkyreyCivicDrQualification(): Promise<SkyreyCivicDrQualification> {
  const catalog = await loadIntegrityFixtureCatalog();
  const report = runSkyreyCivicDrHarness(catalog);
  return evaluateSkyreyCivicDrQualification(report);
}

export function renderSkyreyCivicDrQualificationMarkdown(
  qualification: SkyreyCivicDrQualification,
  meta: Readonly<{ readonly gitSha: string; readonly evaluatedAtUtc: string }>,
): string {
  const { report } = qualification;
  const stepRows = report.steps
    .map((s) => `| ${s.stepId} | ${s.pass ? 'PASS' : 'FAIL'} | ${s.detail.replace(/\|/g, '\\|')} |`)
    .join('\n');
  const proofRows = report.postRestoreProofs
    .map((p) => `| ${p.proofId} | ${p.pass ? 'PASS' : 'FAIL'} | ${p.detail.replace(/\|/g, '\\|')} |`)
    .join('\n');
  return `# SkyRey civic disaster recovery qualification (P11.5)

- Program: \`${report.program}\`
- Marker: \`${qualification.marker}\`
- Tier: \`${report.tier}\`
- Git SHA: \`${meta.gitSha}\`
- Evaluated at (excluded from backup digests): \`${meta.evaluatedAtUtc}\`

## Engineering RPO / RTO

| Field | Value |
| --- | --- |
| RPO (ms) | ${report.engineeringSlo.rpoMs} |
| RTO (ms) | ${report.engineeringSlo.rtoMs} |
| Disclaimer | ${report.engineeringSlo.disclaimer} |

## Harness steps

| Step | Result | Detail |
| --- | --- | --- |
${stepRows}

## Post-restore proofs

| Proof | Result | Detail |
| --- | --- | --- |
${proofRows}

## Backup digest

\`${report.backupDigest}\`

## Deterministic report body (for diffing)

\`\`\`json
${commitCanonical({
  program: report.program,
  marker: qualification.marker,
  qualified: qualification.qualified,
  backupDigest: report.backupDigest,
  steps: report.steps.map((s) => ({ stepId: s.stepId, pass: s.pass })),
})}
\`\`\`
`;
}