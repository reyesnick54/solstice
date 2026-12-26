import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import {
  buildIntegrityExportNdjson,
  deriveMonthlyGraphSnapshotAnchors,
  fullRebuildCivicRecordAfterStoreLoss,
  planEvidenceAnchorReanchor,
  runSkyReyCivicDisasterRecoveryDrill,
  scanCivicIntegrityExportCorruption,
  scanEvidenceVaultRecordCorruption,
  verifyCivicEventLogReplayFromSequenceZero,
} from '@solstice/civic-integrity/assurance';
import { buildSimulationCivicEventLog } from '@solstice/civic-integrity/integrity-read';
import { buildVerificationEpochRoot } from '../packages/civic-integrity/src/verification/epoch-root.ts';
import { loadIntegrityFixtureCatalog } from '../packages/civic-integrity/src/integrity-read/fixture-catalog.ts';

const ROOT = join(import.meta.dirname, '..');
const RUNBOOK = join(ROOT, 'docs/runbooks/SKYREY_CIVIC_DISASTER_RECOVERY.md');
const MASTER = join(ROOT, 'docs/runbooks/SUNREY_DISASTER_RECOVERY_MASTER_RUNBOOK.md');

const EPOCH_INPUTS = {
  epochId: 'cip.epoch.fixture.test',
  beaconDigest: '11'.repeat(32),
  epochRegistryRootDigest: '22'.repeat(32),
  assignmentRootDigest: '33'.repeat(32),
  ballotCommitmentRootDigest: '44'.repeat(32),
  revealRootDigest: '55'.repeat(32),
  coreMembershipDigest: '66'.repeat(32),
  coreModelDigest: '77'.repeat(32),
  foldedModelDigest: '88'.repeat(32),
  collusionRecordDigest: '99'.repeat(32),
  gateDecisionRecordDigests: ['aa'.repeat(32)],
  trackRecordUpdateDigests: ['bb'.repeat(32)],
} as const;

describe('P11.5 SkyRey civic disaster recovery', () => {
  it('links the civic runbook from the master DR runbook', () => {
    const master = readFileSync(MASTER, 'utf8');
    assert.match(master, /SKYREY_CIVIC_DISASTER_RECOVERY\.md/);
    assert.match(readFileSync(RUNBOOK, 'utf8'), /rebuildCivicEvidenceFromAnchors/);
  });

  it('rebuilds civic state from vault and anchors after store loss', async () => {
    const catalog = await loadIntegrityFixtureCatalog();
    const evidence = catalog.claimPipeline.evidence;
    const exportNdjson = buildIntegrityExportNdjson(catalog, '2026-06-30T00:00:00Z');
    const monthly = deriveMonthlyGraphSnapshotAnchors(evidence.graphDigests);
    assert.ok(monthly.length > 0);
    const epochRoot = buildVerificationEpochRoot(EPOCH_INPUTS);
    const rebuilt = fullRebuildCivicRecordAfterStoreLoss({
      snapshotStore: evidence.snapshotStore,
      evidenceVaultRecords: evidence.vault.list(),
      claimVaultRecords: catalog.claimPipeline.vault.list(),
      anchoredBatches: evidence.anchoredBatches,
      anchoredClaimBatch: catalog.claimPipeline.anchoredBatch,
      binding: catalog.claimPipeline.binding,
      clock: new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z')),
      exportNdjson,
      monthlyGraphSnapshotAnchors: monthly,
      anchoredEpochRoots: [{ epochId: EPOCH_INPUTS.epochId, epochRoot }],
      epochRootReplay: [{ epochId: EPOCH_INPUTS.epochId, inputs: EPOCH_INPUTS, anchoredEpochRoot: epochRoot }],
    });
    assert.equal(rebuilt.ok, true, rebuilt.reasons.join('; '));
  });

  it('detects export corruption without silent repair', async () => {
    const catalog = await loadIntegrityFixtureCatalog();
    const exportNdjson = buildIntegrityExportNdjson(catalog, '2026-06-30T00:00:00Z');
    const lines = exportNdjson.split('\n').filter((l) => l.trim().length > 0);
    const idx = lines.findIndex((l) => l.includes('"kind":"graph_node"'));
    const row = JSON.parse(lines[idx]!) as { digest: string; kind: string; payload: Record<string, unknown> };
    row.payload.validTime = '1999-01-01T00:00:00.000Z';
    lines[idx] = JSON.stringify(row);
    const mismatches = scanCivicIntegrityExportCorruption(`${lines.join('\n')}\n`, '2026-06-30T00:00:00Z');
    assert.ok(mismatches.length > 0);
    assert.equal(mismatches[0]!.id, row.digest);
  });

  it('detects vault digest corruption', async () => {
    const catalog = await loadIntegrityFixtureCatalog();
    const row = { ...catalog.claimPipeline.evidence.vault.list()[0]! };
    const tampered = Object.freeze({
      ...row,
      recordSha256: 'f'.repeat(64),
    });
    const mismatches = scanEvidenceVaultRecordCorruption([tampered]);
    assert.ok(mismatches.some((m) => m.id === row.evidenceId));
  });

  it('refuses mainnet reanchor and root mismatch incidents', () => {
    const anchor = {
      txId: 'tx.missing',
      purpose: 'cip.evidence.batch.anchor:demo',
      root: 'aa'.repeat(32),
      vaultRecordHash: 'bb'.repeat(32),
      schemaId: 'sunrey.civic_integrity.evidence_batch.v1',
      payloadBytesHex: 'cc',
    };
    assert.equal(
      planEvidenceAnchorReanchor({
        networkState: 'live',
        missing: anchor,
        newTxId: 'tx.new',
        reason: 'test',
        at: '2026-01-01T00:00:00.000Z',
        anchoredRootByPurpose: new Map(),
      }).outcome,
      'REFUSE',
    );
    const mismatch = planEvidenceAnchorReanchor({
      networkState: 'simulation',
      missing: anchor,
      newTxId: 'tx.new',
      reason: 'test',
      at: '2026-01-01T00:00:00.000Z',
      anchoredRootByPurpose: new Map([[anchor.purpose, 'dd'.repeat(32)]]),
    });
    assert.equal(mismatch.outcome, 'REFUSE');
    if (mismatch.outcome === 'REFUSE') {
      assert.equal(mismatch.code, 'ROOT_MISMATCH');
    }
  });

  it('replays civic event log envelopes from sequence 0', async () => {
    const log = await buildSimulationCivicEventLog();
    const expected = log.replay({ fromSequence: 0n });
    const outcome = verifyCivicEventLogReplayFromSequenceZero({ log, expected });
    assert.equal(outcome.ok, true, outcome.reason);
  });

  it('runs the DR drill with a deterministic report digest', async () => {
    const fixed = '2026-06-15T12:00:00.000Z';
    const a = await runSkyReyCivicDisasterRecoveryDrill(fixed);
    const b = await runSkyReyCivicDisasterRecoveryDrill(fixed);
    assert.equal(a.reportDigest, b.reportDigest);
    assert.equal(a.result, 'PASS');
    assert.notEqual(a.runMetadata.wallClockUtc, '');
    const restarted = new EvidenceVault(new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z')));
    const catalog = await loadIntegrityFixtureCatalog();
    restarted.hydrateFromPersisted(catalog.claimPipeline.evidence.vault.list());
    assert.equal(restarted.verifyChain().ok, true);
  });
});