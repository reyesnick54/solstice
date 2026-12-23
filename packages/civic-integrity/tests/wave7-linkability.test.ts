import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertLinkabilityBelowBound,
  runLinkabilityGame,
  runPrivacyLinkabilityEpochBundle,
} from '../src/privacy/linkability-game.ts';

const VERIFIER_COUNT = 24;
const EPOCH_COUNT = 3;
const SEED = 'skyrey.wave7.linkability.v1';
/** Advantage above uniform guessing (1/N); 95% Wilson-style margin for simulation. */
const MAX_ADVANTAGE = 0.05;
const CONFIDENCE = 0.95;

describe('P7.10 Wave 7 linkability games', () => {
  it('issuer, operator, and chain observers cannot link ballots or vouchers to identities', async () => {
    const bundle = await runPrivacyLinkabilityEpochBundle({
      seed: SEED,
      verifierCount: VERIFIER_COUNT,
      epochCount: EPOCH_COUNT,
    });

    for (const adversary of ['issuer', 'operator', 'chain_observer'] as const) {
      const result = runLinkabilityGame({
        bundle,
        adversary,
        verifierCount: VERIFIER_COUNT,
        maxAllowedAdvantage: MAX_ADVANTAGE,
        confidence: CONFIDENCE,
      });
      assertLinkabilityBelowBound(result);
      assert.equal(result.correctGuesses, 0, `${adversary} must not guess identity`);
    }
  });

  it('documents residual risk: shared redemption address enables issuer+chain correlation', async () => {
    const bundle = await runPrivacyLinkabilityEpochBundle({
      seed: `${SEED}.reuse`,
      verifierCount: VERIFIER_COUNT,
      epochCount: 2,
      addressReuseFractionPerMille: 1000,
    });
    const result = runLinkabilityGame({
      bundle,
      adversary: 'issuer_plus_chain',
      verifierCount: VERIFIER_COUNT,
      maxAllowedAdvantage: 1,
      confidence: CONFIDENCE,
    });
    assert.ok(result.advantage > 0.1, 'address reuse must measurably raise linkability for issuer+chain');
  });

  it('documents residual risk: timing without reuse still fails primary adversaries', async () => {
    const bundle = await runPrivacyLinkabilityEpochBundle({
      seed: `${SEED}.timing`,
      verifierCount: VERIFIER_COUNT,
      epochCount: EPOCH_COUNT,
      immediateRedemptionFractionPerMille: 500,
    });
    const operator = runLinkabilityGame({
      bundle,
      adversary: 'operator',
      verifierCount: VERIFIER_COUNT,
      maxAllowedAdvantage: MAX_ADVANTAGE,
      confidence: CONFIDENCE,
    });
    assertLinkabilityBelowBound(operator);
  });
});