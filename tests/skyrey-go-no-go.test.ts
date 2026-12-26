/**
 * SkyRey Wave 11 — go/no-go trust metrics (P11.6).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  BRIGADING_CAMPAIGN_MIN_ATTACKS,
  buildGoNoGoMetrics,
  buildGoNoGoReport,
  decideGoNoGo,
  dispersionCheckDisabledCorroboration,
  metricEligibleForGo,
  runBrigadingResistanceCampaign,
  runReidentificationSuite,
} from '../packages/civic-integrity/src/assurance/index.ts';
import {
  computeClaimMetrics,
  type GateClaimMetrics,
} from '../packages/civic-integrity/src/gate/runtime.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V2 } from '../packages/civic-integrity/src/verification/params.ts';
import { ONE, qdiv } from '../packages/civic-integrity/src/verification/fixed.ts';
import { fitBridging } from '../packages/civic-integrity/src/verification/bridging.ts';
import { WAVE6_FIXTURE_BEACON } from '../packages/civic-integrity/src/verification/fixtures/wave6-reference.ts';

const ROOT = process.cwd();

const emptyIncidents = Object.freeze({
  schemaVersion: 'skyrey.assurance.incident_register.v1',
  incidents: Object.freeze([]),
});

const emptyContracts = Object.freeze({
  schemaVersion: 'skyrey.assurance.design_partner_contracts.v1',
  contractDigests: Object.freeze([]),
});

describe('SkyRey P11.6 — go/no-go metrics', () => {
  it('de-anonymisation counts planted re-identification leaks', () => {
    const attempts = runReidentificationSuite({
      participationLeaks: [
        {
          epochPseudonym: 'psi.leak',
          personHandle: 'person:fixture',
          registeredAtUtc: '2026-01-01T00:00:00.000Z',
          tokenIssuedAtUtc: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    assert.ok(attempts.some((a) => a.success));
    const metrics = buildGoNoGoMetrics({
      incidents: emptyIncidents,
      contracts: emptyContracts,
      reidentification: {
        participationLeaks: [
          {
            epochPseudonym: 'psi.leak',
            personHandle: 'person:fixture',
            registeredAtUtc: '2026-01-01T00:00:00.000Z',
            tokenIssuedAtUtc: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
      skipHeavyCampaign: true,
    });
    const dean = metrics.find((m) => m.metricId === 'de_anonymisation_incidents')!;
    assert.equal(dean.status, 'NOT_MET');
    assert.match(dean.observed, /incidents=1/);
  });

  it('institutional demand is NO_DATA with zero contract digests', () => {
    const metrics = buildGoNoGoMetrics({
      incidents: emptyIncidents,
      contracts: emptyContracts,
      skipHeavyCampaign: true,
    });
    const demand = metrics.find((m) => m.metricId === 'institutional_demand')!;
    assert.equal(demand.status, 'NO_DATA');
    assert.match(demand.observed, /contractDigests=0/);
  });

  it('simulation and testnet metrics cannot satisfy the go decision', () => {
    const metrics = buildGoNoGoMetrics({
      incidents: emptyIncidents,
      contracts: emptyContracts,
      skipHeavyCampaign: true,
    });
    const eligible = metrics.filter(metricEligibleForGo);
    assert.ok(eligible.length <= 1);
    if (eligible.length === 1) {
      assert.equal(eligible[0]!.metricId, 'brigading_resistance');
    }
    const { decision } = decideGoNoGo(metrics);
    assert.equal(decision, 'NO_GO');
  });

  it('brigading campaign runs 200 attacks without flipping partisan claims', () => {
    const result = runBrigadingResistanceCampaign({ minAttacks: BRIGADING_CAMPAIGN_MIN_ATTACKS });
    assert.equal(result.attacks, 200);
    assert.equal(result.coordinatedStatusChanges, 0);
    const live = runBrigadingResistanceCampaign({ minAttacks: BRIGADING_CAMPAIGN_MIN_ATTACKS });
    assert.equal(live.coordinatedStatusChanges, 0);
  });

  it('dispersion check disabled in a test double allows corroboration where dispersion would block', () => {
    const ratings = Object.freeze([
      { voter: 'v1', claimId: 'claim.x', r: ONE },
      { voter: 'v2', claimId: 'claim.x', r: ONE },
    ]);
    const model = fitBridging(ratings, WAVE6_FIXTURE_BEACON);
    const folded = {
      mu: model.mu,
      bV: model.bV,
      bC: model.bC,
      fV: model.fV,
      fC: model.fC,
      digest: model.digest,
    };
    const capped = new Map([
      ['v1', ONE],
      ['v2', ONE],
    ]);
    const metrics: GateClaimMetrics = computeClaimMetrics({
      claimId: 'claim.x',
      ratings,
      coreModel: model,
      corePsi: new Set(['v1']),
      folded,
      cappedWeights: capped,
      nullifiers: ['n1', 'n2'],
      coordinationFlagged: false,
      minCoreRatings: 1,
      phiMinQ32: SKYREY_VERIFICATION_PARAMS_TESTNET_V2.phiMinQ32,
      includeCoreLevel: true,
    });
    assert.equal(metrics.supportingDispersionQ32 < SKYREY_VERIFICATION_PARAMS_TESTNET_V2.deltaQ32, true);
    assert.equal(dispersionCheckDisabledCorroboration(metrics), true);
    const withDispersion = computeClaimMetrics({
      ...{
        claimId: 'claim.x',
        ratings,
        coreModel: model,
        corePsi: new Set(['v1']),
        folded,
        cappedWeights: capped,
        nullifiers: ['n1', 'n2'],
        coordinationFlagged: false,
        minCoreRatings: 1,
        phiMinQ32: SKYREY_VERIFICATION_PARAMS_TESTNET_V2.phiMinQ32,
        includeCoreLevel: true,
      },
    });
    const lowDispersion = Object.freeze({
      ...withDispersion,
      supportingDispersionQ32: qdiv(ONE, 100n),
    });
    assert.equal(dispersionCheckDisabledCorroboration(lowDispersion), true);
  });

  it('repository default inputs yield NO_GO overall', () => {
    const report = buildGoNoGoReport({
      incidents: emptyIncidents,
      contracts: emptyContracts,
      skipHeavyCampaign: true,
      runMetadata: Object.freeze({ evaluatedAtUtc: '2026-12-26T00:00:00.000Z' }),
    });
    assert.equal(report.decision, 'NO_GO');
    assert.ok(report.decisionReasons.length > 0);
    assert.equal(report.reportDigest.length, 64);
  });

  it('metric arithmetic on hand-checked extraction fixture precision', () => {
    const metrics = buildGoNoGoMetrics({
      incidents: emptyIncidents,
      contracts: emptyContracts,
      skipHeavyCampaign: true,
    });
    const extraction = metrics.find((m) => m.metricId === 'extraction_quality')!;
    assert.equal(extraction.status, 'MET');
    assert.match(extraction.observed, /precisionPercent=100/);
    assert.equal(metricEligibleForGo(extraction), false);
  });
});

describe('SkyRey P11.6 — generated report artifact', () => {
  it('skyrey-go-no-go-latest.json exists after npm run skyrey:go-no-go', () => {
    const path = join(ROOT, 'docs/assurance/skyrey-go-no-go-latest.json');
    try {
      const raw = readFileSync(path, 'utf8');
      const parsed = JSON.parse(raw) as { decision?: string };
      assert.equal(parsed.decision, 'NO_GO');
    } catch {
      assert.fail('run npm run skyrey:go-no-go to generate docs/assurance/skyrey-go-no-go-latest.json');
    }
  });
});