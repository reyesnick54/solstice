import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  SKYREY_TESTNET_EMISSION_PARAMS_V2,
  wiseEmissionTotal,
  wiseSplitForParameterSet,
  workMinorToWQ32,
} from '../src/emission/index.ts';

describe('WISE emission (Wave 2)', () => {
  it('matches shared JSON worked vector (Rust/TS parity)', () => {
    const vector = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '../../sunrey-chain/fixtures/protocol/wise-vector.json'),
        'utf8',
      ),
    ) as {
      readonly workMinor: string;
      readonly phiMinorPpm: string;
      readonly capEMinor: string;
      readonly emissionMinor: string;
      readonly sharesMinor: readonly string[];
      readonly contributions: readonly { readonly epochPseudonym: string; readonly deltaRMinor: string }[];
    };
    const contributions = vector.contributions.map((row) => ({
      epochPseudonym: row.epochPseudonym,
      deltaRMinor: BigInt(row.deltaRMinor),
    }));
    const wQ32 = workMinorToWQ32(BigInt(vector.workMinor));
    const emission = wiseEmissionTotal(wQ32, {
      capEMinor: BigInt(vector.capEMinor),
      phiMinorPpm: BigInt(vector.phiMinorPpm),
      emissionDelayBlocks: 1n,
    });
    assert.equal(emission, BigInt(vector.emissionMinor));
    const shares = wiseSplitForParameterSet(
      SKYREY_TESTNET_EMISSION_PARAMS_V2.parameterSetVersion,
      contributions,
      emission,
    );
    assert.deepEqual(
      shares.map((row) => row.quantity),
      vector.sharesMinor.map((value) => BigInt(value)),
    );
  });

  it('matches civic fixture math and split vector', () => {
    const contributions = Object.freeze([
      { epochPseudonym: 'ver.epo.pseudonym.alpha', deltaRMinor: 600_000n },
      { epochPseudonym: 'ver.epo.pseudonym.beta', deltaRMinor: 400_000n },
    ]);
    const wQ32 = workMinorToWQ32(1_000_000n);
    const emission = wiseEmissionTotal(wQ32, {
      capEMinor: SKYREY_TESTNET_EMISSION_PARAMS_V2.capEMinor,
      phiMinorPpm: SKYREY_TESTNET_EMISSION_PARAMS_V2.phiMinorPpm,
      emissionDelayBlocks: SKYREY_TESTNET_EMISSION_PARAMS_V2.emissionDelayBlocks,
    });
    assert.equal(emission, 500_000n);
    const shares = wiseSplitForParameterSet(
      SKYREY_TESTNET_EMISSION_PARAMS_V2.parameterSetVersion,
      contributions,
      emission,
    );
    assert.equal(shares[0]?.quantity, 300_000n);
    assert.equal(shares[1]?.quantity, 200_000n);
    assert.equal(shares.reduce((sum, row) => sum + row.quantity, 0n), emission);
  });
});