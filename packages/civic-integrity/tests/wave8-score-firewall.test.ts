import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  buildMetamorphicEmitPayload,
  consensusEmissionFingerprint,
  sampleMetamorphicAnchorPayload,
  type ConsensusMetamorphicContext,
} from '@solstice/sunrey-chain/skyrey/emission';
import { wiseSplit } from '@solstice/sunrey-chain/native-assets/wise';
import type { DecoyCivicOutput } from '@solstice/sunrey-chain/skyrey/emission';

import { lintSkyReyCipBoundary } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';

const REPO_ROOT = new URL('../../../', import.meta.url).pathname;

function decoyVariant(polarity: DecoyCivicOutput['polarity'], seed: string): readonly DecoyCivicOutput[] {
  const digest = createHash('sha256').update(`${polarity}:${seed}`).digest('hex');
  return Object.freeze([
    Object.freeze({ outputId: `decoy-${polarity}`, digest, polarity }),
  ]);
}

describe('Wave 8 score firewall (P8.10)', () => {
  it('repository lint: score-blind paths do not transitively import measures', () => {
    assert.deepEqual(lintSkyReyCipBoundary(REPO_ROOT), []);
  });

  it('WISE split and consensus wires ignore decoy civic measure outputs', () => {
    const anchor = sampleMetamorphicAnchorPayload();
    const emit = buildMetamorphicEmitPayload(anchor);
    const baseline: ConsensusMetamorphicContext = Object.freeze({
      anchor,
      emit,
      decoyOutputs: Object.freeze([]),
    });
    const baselineFingerprint = consensusEmissionFingerprint(baseline);
    const baselineWise = wiseSplit(anchor.contributions, emit.totalQuantity);

    for (const polarity of ['inverted', 'zeroed', 'extreme'] as const) {
      const variant: ConsensusMetamorphicContext = Object.freeze({
        anchor,
        emit,
        decoyOutputs: decoyVariant(polarity, polarity),
      });
      assert.equal(consensusEmissionFingerprint(variant), baselineFingerprint, polarity);
      assert.deepEqual(wiseSplit(anchor.contributions, emit.totalQuantity), baselineWise, polarity);
    }
  });
});