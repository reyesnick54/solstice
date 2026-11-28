import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runAtlasE2eTreasuryDemonstration } from '../packages/treasury/src/atlas/release-candidate/e2e-scenario.ts';
import { buildAtlasReleaseCandidateReadinessReport } from '../packages/sunrey-chain/src/atlas/release-candidate/readiness-report.ts';
import { createAtlasReleaseCandidateRuntime } from '../packages/treasury/src/atlas/release-candidate/orchestrator.ts';
import { ATLAS_LIVE_CONNECTIVITY_ENABLED, ATLAS_PRODUCTION_ACTIVE } from '../packages/sunrey-chain/src/atlas/types.ts';

describe('SFF3-018 ATLAS multi-institution release candidate qualification', () => {
  it('never enables live connectivity or production activation', () => {
    assert.equal(ATLAS_PRODUCTION_ACTIVE, false);
    assert.equal(ATLAS_LIVE_CONNECTIVITY_ENABLED, false);
  });

  it('completes treasury cross-currency settlement with verifiable certificate', async () => {
    const report = await runAtlasE2eTreasuryDemonstration();
    assert.equal(report.ok, true);
    assert.ok(report.certificateDigest);
    assert.equal(report.persistenceRoundTrip, true);
  });

  it('records qualification evidence truthfully', () => {
    const runtime = createAtlasReleaseCandidateRuntime();
    const readiness = buildAtlasReleaseCandidateReadinessReport(runtime.metrics.snapshot());
    assert.equal(readiness.readyForLiveRegulatedBanking, false);
    assert.ok(
      readiness.entries.some((row) => row.category === 'EXTERNAL_PARTNER_DEPENDENCY'),
    );
  });
});