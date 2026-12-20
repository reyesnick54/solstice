import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  SKYREY_TESTNET_EMISSION_PARAMS_V2,
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  validateAsciiEpochLabel,
  wiseEmissionTotal,
  wiseSplit,
  wiseSplitForParameterSet,
  wiseSplitLegacyV2,
  workMinorToWQ32,
} from './wise.ts';

type SuiteCase = {
  readonly id: string;
  readonly parameterSetVersion: string;
  readonly contributions: readonly { readonly epochPseudonym: string; readonly deltaRMinor: string }[];
  readonly emissionTotal: string;
  readonly pseudonymsOrdered: readonly string[];
  readonly quantitiesMinor: readonly string[];
};

const suite = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../tests/vectors/wise/suite.json'), 'utf8'),
) as { readonly cases: readonly SuiteCase[] };

describe('WISE (canonical)', () => {
  for (const testCase of suite.cases) {
    it(`vector ${testCase.id}`, () => {
      const contributions = testCase.contributions.map((row) => ({
        epochPseudonym: row.epochPseudonym,
        deltaRMinor: BigInt(row.deltaRMinor),
      }));
      const emissionTotal = BigInt(testCase.emissionTotal);
      const shares = wiseSplitForParameterSet(testCase.parameterSetVersion, contributions, emissionTotal);
      assert.deepEqual(
        shares.map((row) => row.epochPseudonym),
        [...testCase.pseudonymsOrdered],
      );
      assert.deepEqual(
        shares.map((row) => row.quantity),
        testCase.quantitiesMinor.map((value) => BigInt(value)),
      );
    });
  }

  it('matches legacy protocol fixture for v2 alpha/beta', () => {
    const vector = JSON.parse(
      readFileSync(join(import.meta.dirname, '../../fixtures/protocol/wise-vector.json'), 'utf8'),
    ) as {
      readonly workMinor: string;
      readonly emissionMinor: string;
      readonly sharesMinor: readonly string[];
      readonly contributions: readonly { readonly epochPseudonym: string; readonly deltaRMinor: string }[];
    };
    const contributions = vector.contributions.map((row) => ({
      epochPseudonym: row.epochPseudonym,
      deltaRMinor: BigInt(row.deltaRMinor),
    }));
    const wQ32 = workMinorToWQ32(BigInt(vector.workMinor));
    const emission = wiseEmissionTotal(wQ32, SKYREY_TESTNET_EMISSION_PARAMS_V2);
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

  it('rejects non-ASCII epoch labels', () => {
    assert.throws(() => validateAsciiEpochLabel('ver.A'), /epoch label/);
    assert.throws(
      () => wiseSplit([{ epochPseudonym: 'UPPER', deltaRMinor: 1n }], 1n),
      /epoch label/,
    );
  });

  it('v2 legacy replay unchanged for skewed weights', () => {
    const contributions = Object.freeze([
      { epochPseudonym: 'a', deltaRMinor: 1n },
      { epochPseudonym: 'b', deltaRMinor: 1n },
      { epochPseudonym: 'c', deltaRMinor: 98n },
    ]);
    const modern = wiseSplit(contributions, 10n);
    const legacy = wiseSplitLegacyV2(contributions, 10n);
    assert.notDeepEqual(
      modern.map((row) => row.quantity),
      legacy.map((row) => row.quantity),
    );
  });

  it('property: shares sum to E and order invariance', () => {
    const contributors = Array.from({ length: 50 }, (_, index) => ({
      epochPseudonym: `v${index.toString().padStart(3, '0')}`,
      deltaRMinor: BigInt((index % 7) + 1),
    }));
    const emissionTotal = 1_234_567n;
    const baseline = wiseSplit(contributors, emissionTotal);
    const shuffled = [...contributors].reverse();
    const reshuffled = wiseSplit(shuffled, emissionTotal);
    const sum = baseline.reduce((acc, row) => acc + row.quantity, 0n);
    assert.equal(sum, emissionTotal);
    assert.deepEqual(
      baseline.map((row) => [row.epochPseudonym, row.quantity]),
      reshuffled.map((row) => [row.epochPseudonym, row.quantity]),
    );
    for (const row of baseline) {
      const workTotal = contributors.reduce((acc, c) => acc + c.deltaRMinor, 0n);
      const exact = (emissionTotal * row.deltaRMinor) / workTotal;
      assert.ok(row.quantity <= exact + 1n);
      assert.ok(row.quantity >= exact);
    }
  });

  it('property: one-thousand contributors', () => {
    const contributors = Array.from({ length: 1_000 }, (_, index) => ({
      epochPseudonym: `k${index.toString().padStart(4, '0')}`,
      deltaRMinor: 1n,
    }));
    const emissionTotal = 10_003n;
    const shares = wiseSplit(contributors, emissionTotal);
    assert.equal(shares.length, 1_000);
    const sum = shares.reduce((acc, row) => acc + row.quantity, 0n);
    assert.equal(sum, emissionTotal);
    const max = shares.reduce((acc, row) => (row.quantity > acc ? row.quantity : acc), 0n);
    const min = shares.reduce((acc, row) => (row.quantity < acc ? row.quantity : acc), emissionTotal);
    assert.ok(max - min <= 1n);
  });

  it('v3 cap binding via emission total helper', () => {
    const wQ32 = workMinorToWQ32(100n);
    const emission = wiseEmissionTotal(wQ32, {
      capEMinor: 40n,
      phiMinorPpm: SKYREY_TESTNET_EMISSION_PARAMS_V3.phiMinorPpm,
      emissionDelayBlocks: SKYREY_TESTNET_EMISSION_PARAMS_V3.emissionDelayBlocks,
    });
    assert.equal(emission, 40n);
  });
});