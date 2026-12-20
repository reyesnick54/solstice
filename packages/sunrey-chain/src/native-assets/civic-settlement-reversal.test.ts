import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CIVIC_SETTLEMENT_REVERSAL_TX_VERSION,
  CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
  decodeCivicSettlementReversalWithTrailer,
  encodeCivicSettlementReversalPayload,
  encodeCivicSettlementReversalPrefix,
  SKYREY_CIVIC_SETTLEMENT_ISSUER,
  validateCivicSettlementReversalPayload,
} from './civic-settlement-reversal.ts';
import {
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  wiseEmissionTotal,
  wiseParameterSetForEpoch,
  wiseSplitForParameterSet,
  workMinorToWQ32,
} from './wise.ts';

describe('civic settlement reversal wire (Rust parity)', () => {
  it('round-trips development v1 reversal payload', () => {
    const payload = {
      version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION,
      reversalId: 'rev-dev-1',
      epoch: 1n,
      reasonCode: 'OVER_PAYMENT_CORRECTION',
      correctedDistribution: Object.freeze([{ recipient: 'alice', quantity: 60n }]),
      settlementAuthority: SKYREY_CIVIC_SETTLEMENT_ISSUER,
      evidenceDigest: new Uint8Array(32).fill(0xee),
    } as const;
    const encoded = encodeCivicSettlementReversalPayload(payload);
    const { payload: decoded, trailer } = decodeCivicSettlementReversalWithTrailer(encoded);
    assert.equal(trailer.length, 0);
    assert.deepEqual(decoded, payload);
    assert.equal(validateCivicSettlementReversalPayload(payload).ok, true);
  });

  it('round-trips testnet v3 v2 reversal prefix and recomputes WISE burn split', () => {
    const original = Object.freeze([
      { epochPseudonym: 'ver.epo.pseudonym.alpha', deltaRMinor: 600_000n },
      { epochPseudonym: 'ver.epo.pseudonym.beta', deltaRMinor: 400_000n },
    ]);
    const corrected = Object.freeze([
      { epochPseudonym: 'ver.epo.pseudonym.alpha', deltaRMinor: 300_000n },
      { epochPseudonym: 'ver.epo.pseudonym.beta', deltaRMinor: 400_000n },
    ]);
    const epochParams = wiseParameterSetForEpoch(
      SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
      1n,
    );
    const originalTotal = wiseEmissionTotal(workMinorToWQ32(1_000_000n), epochParams);
    assert.equal(originalTotal, 500_000n);
    const originalShares = wiseSplitForParameterSet(
      SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
      original,
      originalTotal,
    );
    assert.equal(originalShares[0]!.quantity, 300_000n);
    assert.equal(originalShares[1]!.quantity, 200_000n);

    const correctedW = workMinorToWQ32(700_000n);
    const correctedTotal = wiseEmissionTotal(correctedW, epochParams);
    const correctedShares = wiseSplitForParameterSet(
      SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
      corrected,
      correctedTotal,
    );
    assert.equal(correctedShares[0]!.quantity, 150_000n);
    assert.equal(correctedShares[1]!.quantity, 200_000n);
    assert.equal(originalShares[0]!.quantity - correctedShares[0]!.quantity, 150_000n);

    const payload = {
      version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
      reversalId: 'civic.reversal.test.001',
      epoch: 1n,
      reasonCode: 'OVER_PAYMENT_CORRECTION',
      correctedSettlementContributions: corrected,
      evidenceDigest: new Uint8Array(32).fill(0x42),
    } as const;
    const prefix = encodeCivicSettlementReversalPrefix(payload);
    const encoded = encodeCivicSettlementReversalPayload(payload);
    assert.ok(encoded.subarray(0, prefix.length).equals(prefix));
    const { payload: decoded } = decodeCivicSettlementReversalWithTrailer(encoded);
    assert.deepEqual(decoded, payload);
  });
});