import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  wiseEmissionTotal,
  wiseSplitForParameterSet,
  workMinorToWQ32,
  SKYREY_TESTNET_EMISSION_PARAMS_V2,
} from './wise.ts';

import {
  distributionMerkleRoot,
  encodeEmitEpochPayload,
  SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION,
  validateEmitEpochPayload,
  skyEmissionComputedEvent,
} from './emit-epoch.ts';

const vectors = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', '..', 'fixtures', 'protocol', 'emit-epoch-vectors.json'), 'utf8'),
) as {
  readonly goldenEmitEpoch: {
    readonly encodedHex: string;
    readonly distributionRootHex: string;
  };
};

describe('SkyRey EMIT_EPOCH encoding', () => {
  it('matches Rust golden vector', () => {
    const emissionRecordDigest = Buffer.alloc(32, 0xab);
    const distribution = Object.freeze([
      { recipient: 'alice', quantity: 100n },
      { recipient: 'bob', quantity: 200n },
    ] as const);
    const distributionRoot = distributionMerkleRoot(distribution);
    assert.equal(distributionRoot.toString('hex'), vectors.goldenEmitEpoch.distributionRootHex);
    const payload = Object.freeze({
      version: 1,
      assetId: 'SKYREY_COIN' as const,
      epoch: 1n,
      emissionRecordDigest,
      totalQuantity: 300n,
      distributionRoot,
      distribution,
      contributions: Object.freeze([]),
      parameterSetVersion: SKYREY_DEVELOPMENT_PARAMETER_SET_VERSION,
    });
    const validated = validateEmitEpochPayload(payload);
    assert.equal(validated.ok, true);
    if (validated.ok) {
      assert.equal(validated.encoded.toString('hex'), vectors.goldenEmitEpoch.encodedHex);
      assert.equal(encodeEmitEpochPayload(payload).toString('hex'), vectors.goldenEmitEpoch.encodedHex);
    }
  });

  it('agrees with Rust WISE worked vector (shared JSON fixture)', () => {
    const vector = JSON.parse(
      readFileSync(join(import.meta.dirname, '..', '..', 'fixtures', 'protocol', 'wise-vector.json'), 'utf8'),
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
    const emission = wiseEmissionTotal(wQ32, {
      capEMinor: SKYREY_TESTNET_EMISSION_PARAMS_V2.capEMinor,
      phiMinorPpm: SKYREY_TESTNET_EMISSION_PARAMS_V2.phiMinorPpm,
      emissionDelayBlocks: SKYREY_TESTNET_EMISSION_PARAMS_V2.emissionDelayBlocks,
    });
    const shares = wiseSplitForParameterSet(
      SKYREY_TESTNET_EMISSION_PARAMS_V2.parameterSetVersion,
      contributions,
      emission,
    );
    assert.equal(emission, BigInt(vector.emissionMinor));
    assert.deepEqual(
      shares.map((row) => row.quantity),
      vector.sharesMinor.map((value) => BigInt(value)),
    );
  });

  it('emits SkyEmissionComputed evidence shape', () => {
    const event = skyEmissionComputedEvent({
      epoch: 1n,
      totalQuantity: 300n,
      emissionRecordDigestHex: 'ab'.repeat(32),
      distributionRootHex: vectors.goldenEmitEpoch.distributionRootHex,
      computedAtUtc: '2026-12-20T00:00:00.000Z',
    });
    assert.equal(event.type, 'SkyEmissionComputed');
    assert.equal(event.payload.emissionMinor, '300');
    assert.equal(event.payload.inputDigests.length, 2);
  });
});