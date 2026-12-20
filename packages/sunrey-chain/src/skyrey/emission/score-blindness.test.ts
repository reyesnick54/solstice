import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { fieldNameViolatesI1, I1_FORBIDDEN_FIELD_FRAGMENTS } from './i1-type-guard.ts';
import {
  emissionComputationDigestHex,
  runWorkIndexedEmission,
  type DecoyCivicOutput,
  type EmissionMetamorphicContext,
} from './metamorphic.ts';
import type { SettledWork } from './settled-work.ts';

const DIGEST_32 = new Uint8Array(32);

function sampleSettled(): SettledWork {
  return Object.freeze({
    epochId: 'civic.epoch.fixture.002',
    settlementRootDigest: DIGEST_32,
    claims: Object.freeze([
      Object.freeze({
        claimId: 'civic.claim.fixture.101',
        verifiers: Object.freeze([
          Object.freeze({ verifierPseudonym: 'ver.epo.pseudonym.a', workMinor: 2_500_000n }),
          Object.freeze({ verifierPseudonym: 'ver.epo.pseudonym.b', workMinor: 1_500_000n }),
          Object.freeze({ verifierPseudonym: 'ver.epo.pseudonym.c', workMinor: 1_000_000n }),
        ]),
      }),
      Object.freeze({
        claimId: 'civic.claim.fixture.102',
        verifiers: Object.freeze([
          Object.freeze({ verifierPseudonym: 'ver.epo.pseudonym.d', workMinor: 3_000_000n }),
        ]),
      }),
    ]),
  });
}

function decoyVariant(polarity: DecoyCivicOutput['polarity'], seed: string): readonly DecoyCivicOutput[] {
  const digest = createHash('sha256').update(`${polarity}:${seed}`).digest('hex');
  return Object.freeze([
    Object.freeze({ outputId: `decoy-${polarity}-a`, digest, polarity }),
    Object.freeze({
      outputId: `decoy-${polarity}-b`,
      digest: createHash('sha256').update(`${digest}:inv`).digest('hex'),
      polarity,
    }),
  ]);
}

describe('SkyRey emission CIP I1 score-blindness (TypeScript)', () => {
  it('surface guard rejects forbidden field-name fragments', () => {
    for (const frag of I1_FORBIDDEN_FIELD_FRAGMENTS) {
      assert.equal(fieldNameViolatesI1(`civic${frag}Value`), true, frag);
    }
    assert.equal(fieldNameViolatesI1('workUnitsMinor'), false);
    assert.equal(fieldNameViolatesI1('verifierPseudonym'), false);
  });

  it('metamorphic: E_e and shares are identical for random, inverted, and zeroed decoy outputs', () => {
    const settled = sampleSettled();
    const capMinor = 10_000_000_000_000n;
    const phiPpm = 750_000n;
    const base: EmissionMetamorphicContext = Object.freeze({
      settled,
      capMinor,
      phiPpm,
      decoyOutputs: Object.freeze([]),
    });
    const baseline = runWorkIndexedEmission(base);
    const variants: EmissionMetamorphicContext[] = [
      { ...base, decoyOutputs: decoyVariant('random', 'a') },
      { ...base, decoyOutputs: decoyVariant('inverted', 'b') },
      { ...base, decoyOutputs: decoyVariant('zeroed', 'c') },
    ];
    for (const variant of variants) {
      const result = runWorkIndexedEmission(variant);
      assert.equal(result.emissionMinor, baseline.emissionMinor);
      assert.deepEqual(result.shares, baseline.shares);
      assert.equal(emissionComputationDigestHex(result), emissionComputationDigestHex(baseline));
    }
    assert.equal(baseline.emissionMinor, 6_000_000n);
    assert.equal(baseline.shares.reduce((sum, row) => sum + row.quantity, 0n), baseline.emissionMinor);
  });
});