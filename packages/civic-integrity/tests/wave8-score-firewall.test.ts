import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildMetamorphicEmitPayload,
  consensusEmissionFingerprint,
  sampleMetamorphicAnchorPayload,
} from '@solstice/sunrey-chain/skyrey/emission';

describe('Wave 8 score firewall (P8.10)', () => {
  it('emission fingerprint unchanged when decoy measure outputs differ', () => {
    const anchor = sampleMetamorphicAnchorPayload();
    const emit = buildMetamorphicEmitPayload(anchor);
    const baseline = Object.freeze({ anchor, emit, decoyOutputs: Object.freeze([]) });
    const withDecoy = Object.freeze({
      anchor,
      emit,
      decoyOutputs: Object.freeze([
        Object.freeze({ outputId: 'lens-flip', digest: 'ff'.repeat(32), polarity: 'inverted' as const }),
      ]),
    });
    assert.equal(consensusEmissionFingerprint(baseline), consensusEmissionFingerprint(withDecoy));
  });
});