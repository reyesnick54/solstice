/**
 * P11.3 — SkyRey / CIP formal models (executable twins + code conformance).
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { TESTIMONY_VAULT_ENABLED } from '../packages/civic-integrity/src/testimony/flags.ts';
import { PUBLICATION_ENABLED } from '../packages/civic-integrity/src/measures/board/types.ts';
import { ALLOWED_TRANSITIONS } from '../packages/civic-integrity/src/status/transitions.ts';
import { computeEmissionMinor } from '../packages/sunrey-chain/src/skyrey/emission/emission-computation.ts';
import { checkTraceConformance, replayTrace } from '../packages/sunrey-chain/src/formal/conformance.ts';
import { exploreModel, requireVerified } from '../packages/sunrey-chain/src/formal/explore.ts';
import {
  createBrokenCivicClaimStatusModel,
  createBrokenScoreBlindnessI1Model,
  createBrokenSkyReyEmissionModel,
  createBrokenTestimonyQuorumModel,
  createCivicClaimStatusModel,
  createScoreBlindnessI1Model,
  createSkyReyEmissionModel,
  createTestimonyQuorumModel,
  emissionModelArithmeticCheck,
  FORMAL_CIVIC_CLAIM_TRANSITION_TABLE,
} from '../packages/sunrey-chain/src/formal/models/index.ts';
import { FORMAL_SMOKE_PROFILE } from '../packages/sunrey-chain/src/formal/profiles.ts';
import { loadFormalModelRegistry } from '../packages/sunrey-chain/src/formal/registry.ts';
import {
  civicClaimWave6RebuttalTrace,
  civicClaimWave6Trace,
  scoreBlindnessWave8Trace,
  skyreyEmissionWave3Trace,
  testimonyWave10Trace,
} from '../packages/sunrey-chain/src/formal/traces.ts';

const ROOT = join(import.meta.dirname, '..');

const bounds = {
  validators: FORMAL_SMOKE_PROFILE.consensusValidators,
  maxHeight: 4,
  maxRound: 2,
  maxQuantity: FORMAL_SMOKE_PROFILE.maxQuantity,
  maxEpochs: FORMAL_SMOKE_PROFILE.maxEpochs,
};

function transitionTablesEqual(
  left: Readonly<Record<string, readonly string[]>>,
  right: Readonly<Record<string, readonly string[]>>,
): boolean {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  if (leftKeys.join(',') !== rightKeys.join(',')) {
    return false;
  }
  for (const key of leftKeys) {
    const a = [...(left[key] ?? [])].sort().join(',');
    const b = [...(right[key] ?? [])].sort().join(',');
    if (a !== b) {
      return false;
    }
  }
  return true;
}

describe('P11.3 SkyRey formal models', () => {
  it('uses the one chain formal registry (no second registry)', () => {
    assert.equal(existsSync(join(ROOT, 'packages/civic-integrity/formal')), false);
    const registry = loadFormalModelRegistry();
    for (const row of registry.models.filter((m) => ['CIVIC_CLAIM_STATUS', 'SKYREY_EMISSION', 'SCORE_BLINDNESS_I1', 'TESTIMONY_QUORUM'].includes(m.modelId))) {
      assert.equal(existsSync(join(ROOT, row.tlaModule)), true, row.tlaModule);
    }
  });

  it('TESTIMONY_QUORUM and I4 posture match the code switches', () => {
    // The quorum model's default run has allowLiveVault=false; the code switch must agree.
    assert.equal(TESTIMONY_VAULT_ENABLED, false);
    assert.equal(PUBLICATION_ENABLED, false);
  });

  it('registers the four SkyRey CIP models', () => {
    const registry = loadFormalModelRegistry();
    const ids = new Set<string>(registry.models.map((row) => row.modelId));
    for (const required of ['CIVIC_CLAIM_STATUS', 'SKYREY_EMISSION', 'SCORE_BLINDNESS_I1', 'TESTIMONY_QUORUM']) {
      assert.equal(ids.has(required), true, required);
    }
  });

  it('model checks smoke bounds for all four twins', () => {
    requireVerified(exploreModel(createCivicClaimStatusModel(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'));
    requireVerified(exploreModel(createSkyReyEmissionModel(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'));
    requireVerified(exploreModel(createScoreBlindnessI1Model(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'));
    requireVerified(exploreModel(createTestimonyQuorumModel(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'));
  });

  it('broken variants are caught within stated bounds', () => {
    const results = [
      exploreModel(createBrokenCivicClaimStatusModel(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'),
      exploreModel(createBrokenSkyReyEmissionModel(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'),
      exploreModel(createBrokenScoreBlindnessI1Model(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'),
      exploreModel(createBrokenTestimonyQuorumModel(bounds), 'FORMAL_SMOKE', 'sunrey-formal-explicit-state/1'),
    ];
    for (const result of results) {
      assert.equal(
        result.result === 'COUNTEREXAMPLE_FOUND' || result.properties.some((p) => p.result === 'COUNTEREXAMPLE_FOUND'),
        true,
        result.modelId,
      );
    }
  });

  it('CIVIC_CLAIM_STATUS transition table matches implementation', () => {
    assert.equal(transitionTablesEqual(FORMAL_CIVIC_CLAIM_TRANSITION_TABLE, ALLOWED_TRANSITIONS), true);
    const mutated = { ...FORMAL_CIVIC_CLAIM_TRANSITION_TABLE, PROPOSED: ['SUPERSEDED'] as const };
    assert.equal(transitionTablesEqual(mutated, ALLOWED_TRANSITIONS), false);
  });

  it('SKYREY_EMISSION arithmetic matches WISE implementation on bounded inputs', () => {
    for (const work of [0n, 1n, 2n, 5n, 10n]) {
      for (const cap of [5n, 10n, 100n]) {
        const input = { workUnitsMinor: work, capMinor: cap, phiPpm: 500_000n };
        assert.equal(emissionModelArithmeticCheck(input), computeEmissionMinor(input));
      }
    }
  });

  it('replays Wave 6 / 8 civic fixture traces against models', () => {
    const traces = [
      civicClaimWave6Trace(),
      civicClaimWave6RebuttalTrace(),
      skyreyEmissionWave3Trace(),
      scoreBlindnessWave8Trace(),
      testimonyWave10Trace(),
    ];
    for (const trace of traces) {
      const replay = replayTrace(trace);
      assert.equal(replay.aligned, true, `${trace.id}: ${replay.reason}`);
    }
    const conformance = checkTraceConformance(traces);
    assert.ok(conformance.every((row) => row.aligned));
  });
});