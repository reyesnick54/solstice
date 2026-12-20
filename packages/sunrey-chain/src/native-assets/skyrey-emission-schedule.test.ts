import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { wiseEmissionTotal, workMinorToWQ32 } from './wise.ts';
import {
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256,
  skyreyTestnetCumulativeCapsThrough,
  skyreyTestnetV3EpochCap,
  wiseParameterSetForEpoch,
} from './skyrey-emission-schedule.ts';

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/protocol');

describe('SkyRey testnet v3 emission schedule', () => {
  it('frozen golden v3 parameter digest is stable', () => {
    const canonical =
      '{"capFloorMinor":"100000000000","capInitialMinor":"10000000000000","challengeWindowBlocks":"1209600","decayDen":"100","decayNum":"99","decayPeriodEpochs":"52","emissionDelayBlocks":"1","emitEpochPayloadTag":"NativeAssetEmitEpochV2","emitEpochTxVersion":2,"frozen":true,"parameterSetVersion":"skyrey.emission.params.testnet.v3","phiMinorPpm":"500000","settlementAnchorTag":"SkyReySettlementAnchorV1","testnetBlockIntervalMs":"1000","wiseSplitRuleId":"skyrey.wise.split.largest_remainder_by_pseudonym.v1"}';
    const digest = createHash('sha256').update(canonical, 'utf8').digest('hex');
    assert.equal(digest, SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256);
    assert.equal(SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion, 'skyrey.emission.params.testnet.v3');
  });

  it('520-epoch cap vector matches fixture', () => {
    const fixture = JSON.parse(
      readFileSync(join(fixtureDir, 'skyrey-epoch-cap-schedule-520.json'), 'utf8'),
    ) as {
      schedule: [number, string][];
      cumulativeCapThrough520: string;
    };
    assert.equal(fixture.schedule.length, 520);
    for (const [epoch, cap] of fixture.schedule) {
      assert.equal(skyreyTestnetV3EpochCap(BigInt(epoch)).toString(), cap, `epoch ${epoch}`);
    }
    assert.equal(
      skyreyTestnetCumulativeCapsThrough(
        'skyrey.emission.params.testnet.v3',
        520n,
      ).toString(),
      fixture.cumulativeCapThrough520,
    );
  });

  it('WISE emission is capped at Cap_e for v3', () => {
    const params = wiseParameterSetForEpoch('skyrey.emission.params.testnet.v3', 1n);
    const w = workMinorToWQ32(params.capEMinor * 10n);
    assert.equal(wiseEmissionTotal(w, params), params.capEMinor);
  });
});