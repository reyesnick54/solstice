import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  captureCivicDurableSnapshot,
  rebuildCivicStoreAfterDbLoss,
  runSkyreyDisasterRecoveryDrill,
  reanchorMissingCivicAnchors,
  SimulationCivicAnchorChain,
  SKYREY_MAINNET_REANCHOR_REFUSAL,
  scanCivicRecordCorruption,
  SKYREY_CIVIC_RUNBOOK_COMMANDS,
} from '../packages/civic-integrity/src/assurance/index.ts';
import { loadIntegrityFixtureCatalog } from '../packages/civic-integrity/src/integrity-read/fixture-catalog.ts';

const ROOT = join(import.meta.dirname, '..');

describe('P11.5 SkyRey civic disaster recovery (simulation)', () => {
  it('store rebuild is digest-identical across repeated drills', async () => {
    const first = await runSkyreyDisasterRecoveryDrill();
    const second = await runSkyreyDisasterRecoveryDrill();
    assert.equal(first.reportDigest, second.reportDigest);
    assert.ok(first.scenarios.every((row) => row.pass));
    assert.ok(second.scenarios.every((row) => row.pass));
  });

  it('full rebuild after database loss matches baseline state digest', async () => {
    const catalog = await loadIntegrityFixtureCatalog();
    const durable = await captureCivicDurableSnapshot(catalog);
    const a = await rebuildCivicStoreAfterDbLoss({ durable, catalog });
    const b = await rebuildCivicStoreAfterDbLoss({ durable, catalog });
    assert.equal(a.stateDigest, b.stateDigest);
    assert.ok(a.graphDigestMatches.every((row) => row.pass));
  });

  it('reanchor keeps the root and is idempotent', () => {
    const chain = new SimulationCivicAnchorChain();
    const entry = Object.freeze({
      purpose: 'cip.evidence.batch.anchor:fixture',
      root: 'a'.repeat(64),
      payload: Object.freeze({
        vaultRecordHash: 'a'.repeat(64),
        schemaId: 'sunrey.civic_integrity.evidence_batch.v1',
        purpose: 'cip.evidence.batch.anchor:fixture',
      }),
      txId: 'missing-tx',
      networkProfile: 'testnet' as const,
    });
    const first = reanchorMissingCivicAnchors({
      entries: [entry],
      chain,
      atUtc: '2026-06-22T00:00:00.000Z',
      reason: 'TEST',
    });
    assert.equal(first.records.length, 1);
    assert.equal(first.records[0]!.root, entry.root);
    const second = reanchorMissingCivicAnchors({
      entries: [entry],
      chain,
      existingRecords: first.records,
      atUtc: '2026-06-22T00:00:00.000Z',
      reason: 'TEST',
    });
    assert.equal(second.records.length, 0);
  });

  it('changed root is refused and flagged', () => {
    const outcome = reanchorMissingCivicAnchors({
      entries: [
        Object.freeze({
          purpose: 'cip.evidence.batch.anchor:bad',
          root: 'b'.repeat(64),
          payload: Object.freeze({
            vaultRecordHash: 'c'.repeat(64),
            schemaId: 'sunrey.civic_integrity.evidence_batch.v1',
            purpose: 'cip.evidence.batch.anchor:bad',
          }),
          txId: 'tx-bad',
          networkProfile: 'simulation' as const,
        }),
      ],
      chain: new SimulationCivicAnchorChain(),
      atUtc: '2026-06-22T00:00:00.000Z',
      reason: 'INCIDENT',
    });
    assert.equal(outcome.records.length, 0);
    assert.equal(outcome.refusedRootMismatch.length, 1);
  });

  it('refuses mainnet reanchor', () => {
    assert.throws(
      () =>
        reanchorMissingCivicAnchors({
          entries: [
            Object.freeze({
              purpose: 'cip.evidence.batch.anchor:mainnet',
              root: 'd'.repeat(64),
              payload: Object.freeze({
                vaultRecordHash: 'd'.repeat(64),
                schemaId: 'sunrey.civic_integrity.evidence_batch.v1',
                purpose: 'cip.evidence.batch.anchor:mainnet',
              }),
              txId: 'tx-mainnet',
              networkProfile: 'mainnet' as never,
            }),
          ],
          chain: new SimulationCivicAnchorChain(),
          atUtc: '2026-06-22T00:00:00.000Z',
          reason: 'MAINNET',
        }),
      (error: Error) => error.message === SKYREY_MAINNET_REANCHOR_REFUSAL,
    );
  });

  it('corruption scan reports mismatches without repairing', () => {
    const findings = scanCivicRecordCorruption([
      Object.freeze({
        recordId: 'ok',
        kind: 'graph_node',
        payload: { nodeId: 'n1' },
        storedDigest: '0'.repeat(64),
        asOfUtc: '2026-06-15T12:00:00.000Z',
      }),
    ]);
    assert.equal(findings.length, 1);
    assert.notEqual(findings[0]!.expectedDigest, findings[0]!.storedDigest);
  });

  it('runbook references only commands that exist', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    for (const row of SKYREY_CIVIC_RUNBOOK_COMMANDS) {
      assert.equal(existsSync(join(ROOT, row.runbookPath)), true, row.runbookPath);
      assert.equal(typeof pkg.scripts?.[row.npmScript], 'string', row.npmScript);
    }
  });
});