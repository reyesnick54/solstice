import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import { fragmentRelayObject, beginFragmentReassembly, absorbRelayFragment, reassembledRelayObject } from './fragmentation.ts';

describe('relay fragmentation preserves envelope_digest', () => {
  it('round-trips an immutable object across chunked frames', () => {
    const object = createImmutableApplicationObject({
      object_id: asReyBeamObjectId('obj-frag'),
      object_key: asReyBeamObjectKey('key-frag'),
      envelope_digest: asReyBeamEnvelopeDigest('d'.repeat(64)),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(99n, 'USD'),
        memo: 'frag',
      }),
      recipient_authority: Object.freeze({
        recipient_ref: 'recipient-frag',
        authority_digest: 'auth-frag',
      }),
      lifetime_deadline: asUtcInstant('2026-12-31T23:59:59Z'),
    });

    const fragments = fragmentRelayObject(object, 32);
    assert.ok(fragments.length > 1);

    let state = beginFragmentReassembly(fragments[0]!);
    for (let index = 1; index < fragments.length; index += 1) {
      const merged = absorbRelayFragment(state, fragments[index]!);
      assert.equal('kind' in merged, false);
      state = merged as typeof state;
    }
    const restored = reassembledRelayObject(state);
    assert.equal('kind' in restored, false);
    if ('kind' in restored) {
      return;
    }
    assert.equal(restored.envelope_digest, object.envelope_digest);
    assert.equal(restored.object_key, object.object_key);
    assert.equal(restored.economic_terms.transfer.minorUnits, 99n);
  });
});