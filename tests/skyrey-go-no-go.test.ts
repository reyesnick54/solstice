import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import {
  buildSkyReyGoNoGoReport,
  collectSkyReyGoNoGoMetrics,
  decideGoFromMetrics,
  digestGoNoGoReportBody,
  runBrigadingResistanceCampaign,
  runReidentificationAssuranceSuite,
  sealSkyReyGoNoGoReport,
  BRIGADING_CAMPAIGN_ATTACK_MIN,
} from '@solstice/civic-integrity/assurance';

const ROOT = join(import.meta.dirname, '..');
const LATEST = join(ROOT, 'docs/assurance/skyrey-go-no-go-latest.json');
const TELEMETRY = join(ROOT, 'docs/assurance/skyrey-status-telemetry.json');

describe('P11.6 SkyRey go / no-go assurance', () => {
  it('fixture arithmetic: status reversal rate from telemetry', () => {
    const telemetry = JSON.parse(readFileSync(TELEMETRY, 'utf8')) as {
      finalizedStatusTransitions: number;
      statusReversals: number;
    };
    const rate = (telemetry.statusReversals * 100) / telemetry.finalizedStatusTransitions;
    assert.equal(rate, 4.2);
    const metrics = collectSkyReyGoNoGoMetrics({ repoRoot: ROOT });
    const row = metrics.find((m) => m.metricId === 'status_reversal_rate');
    assert.ok(row);
    assert.equal(row!.status, 'NOT_MET');
    assert.equal(row!.observed, '4.20%');
  });

  it('simulation provenance cannot GO even when raw metrics look good', () => {
    const metrics = collectSkyReyGoNoGoMetrics({ repoRoot: ROOT, provenance: 'SIMULATION' });
    assert.equal(decideGoFromMetrics(metrics), 'NO_GO');
    const counts = metrics.filter((m) => m.countsForGo);
    assert.ok(counts.length <= 1, 'only brigading may count under simulation');
    if (counts.length === 1) {
      assert.equal(counts[0]!.metricId, 'brigading_resistance');
    }
  });

  it('brigading campaign runs at least 200 attacks with zero breaches on fixtures', () => {
    const campaign = runBrigadingResistanceCampaign(BRIGADING_CAMPAIGN_ATTACK_MIN);
    assert.equal(campaign.attackCount, 200);
    assert.equal(campaign.breachCount, 0);
    const metric = collectSkyReyGoNoGoMetrics({ repoRoot: ROOT }).find((m) => m.metricId === 'brigading_resistance');
    assert.equal(metric?.status, 'MET');
    assert.equal(metric?.countsForGo, true);
  });

  it('planted re-identification leak increments incident pressure', () => {
    const suite = runReidentificationAssuranceSuite({ plantedLeak: true });
    assert.ok(suite.breaches > 0);
    const metrics = collectSkyReyGoNoGoMetrics({ repoRoot: ROOT, plantedReidentificationLeak: true });
    const row = metrics.find((m) => m.metricId === 'de_anonymisation_incidents');
    assert.equal(row?.status, 'NOT_MET');
    assert.equal(row?.observed, String(suite.breaches));
  });

  it('institutional demand is zero with empty operator contracts', () => {
    const row = collectSkyReyGoNoGoMetrics({ repoRoot: ROOT }).find(
      (m) => m.metricId === 'institutional_demand_operator_contracts',
    );
    assert.equal(row?.observed, '0');
    assert.equal(row?.status, 'NOT_MET');
  });

  it('current repository state reports NO_GO with stable digest', () => {
    const a = buildSkyReyGoNoGoReport({ repoRoot: ROOT });
    const b = buildSkyReyGoNoGoReport({ repoRoot: ROOT });
    assert.equal(a.decision, 'NO_GO');
    assert.equal(a.reportDigest, b.reportDigest);
    assert.equal(digestGoNoGoReportBody(a), a.reportDigest);
    const vault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z')));
    const sealed = sealSkyReyGoNoGoReport(a, vault);
    assert.equal(sealed.vaultRecordHash?.length, 64);
    vault.verifyChain();
  });

  it('writes skyrey-go-no-go-latest.json when the npm script has been run', () => {
    try {
      const raw = readFileSync(LATEST, 'utf8');
      const parsed = JSON.parse(raw) as { decision: string; reportDigest: string };
      assert.equal(parsed.decision, 'NO_GO');
      assert.equal(parsed.reportDigest.length, 64);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }
      throw error;
    }
  });
});