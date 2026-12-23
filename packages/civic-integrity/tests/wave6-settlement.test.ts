import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildSettledWork,
  buildSettlementContributions,
  emissionSharesForSettlement,
  runVerificationEpoch,
  mergeEpochTracks,
  POBV_DEFAULT_PARAMS_TESTNET_V1,
  createTrackRecordState,
} from '../src/verification/index.ts';
import { buildScenarioWorld } from '../src/verification/simulator/scenarios.ts';

describe('P6.9 PoBV settlement and WISE path', () => {
  it('aggregates epoch work into SettledWork and WISE emission shares', () => {
    const def = Object.freeze({
      id: 'brigade_10' as const,
      seed: 'settlement.fixture',
      epochCount: 1,
      params: POBV_DEFAULT_PARAMS_TESTNET_V1,
    });
    const world = buildScenarioWorld(def);
    const track = new Map<string, ReturnType<typeof createTrackRecordState>>();
    const epoch = runVerificationEpoch(
      {
        epochId: 'epoch.settlement.0',
        epochIndex: 1n,
        scenarioSeed: def.seed,
        params: def.params,
        verifiers: world.verifiers.map((v) => ({ ...v, isAttacker: false })),
        claims: world.claims.slice(0, 2),
        goldClaims: world.goldClaims.slice(0, 2),
        ballotsPerClaim: 18,
        noiseScaleQ32: 1n << 28n,
      },
      track,
    );
    const rows = epoch.settlementRows;
    assert.ok(rows.length > 0);
    const settled = buildSettledWork('epoch.settlement.0', rows);
    assert.equal(settled.epochId, 'epoch.settlement.0');
    assert.equal(settled.settlementRootDigest.length, 32);
    const { emissionTotal, totalWork } = emissionSharesForSettlement(rows, 1n);
    assert.ok(totalWork > 0n);
    assert.ok(emissionTotal > 0n);
    mergeEpochTracks(track, epoch.trackRecords);
  });
});