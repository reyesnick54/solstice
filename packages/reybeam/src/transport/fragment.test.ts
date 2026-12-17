import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asReyBeamEnvelopeDigest, asReyBeamObjectId } from '../ids.ts';
import {
  canonicalAuthenticatedEnvelopeJson,
  computeEnvelopeDigest,
  deriveEnvelopeIdentity,
} from '../object/envelope-identity.ts';
import {
  REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
  asAuthenticatedOriginIdentity,
  asReyBeamObjectId as asObjectEnvelopeId,
  type ReyBeamAuthenticatedEnvelope,
} from '../object/types.ts';
import {
  createFragmentReassemblyBuffer,
  envelopeBytesFromAuthenticatedEnvelope,
  fragmentTransportObject,
  ingestTransportFragment,
  missingTransportFragmentIndices,
  reassembleTransportFragments,
  tryReassembleTransportObject,
  verifyObjectBytesAgainstEnvelopeDigest,
  type FragmentableTransportObject,
} from './fragment.ts';

function largeEnvelope(byteCount: number): ReyBeamAuthenticatedEnvelope {
  const padding = 'x'.repeat(byteCount);
  return Object.freeze({
    schemaVersion: REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
    objectId: asObjectEnvelopeId('obj-fragment-large-001'),
    payload: Object.freeze({
      kind: 'simulated-sealed-payload',
      body: padding,
    }),
    authentication: Object.freeze({
      originIdentity: asAuthenticatedOriginIdentity('origin:device-sim-7'),
      proofType: 'simulation-mac',
      proof: 'proof-fixed-for-fragment-tests',
    }),
  });
}

function fragmentableFromEnvelope(
  envelope: ReyBeamAuthenticatedEnvelope,
): FragmentableTransportObject {
  const identity = deriveEnvelopeIdentity(envelope);
  return Object.freeze({
    object_id: asReyBeamObjectId(envelope.objectId),
    envelope_digest: asReyBeamEnvelopeDigest(identity.envelopeDigest),
    object_bytes: envelopeBytesFromAuthenticatedEnvelope(envelope),
  });
}

describe('reybeam transport fragmentation', () => {
  it('fragments and reassembles a large object with matching envelope_digest', () => {
    const envelope = largeEnvelope(900);
    const input = fragmentableFromEnvelope(envelope);
    const fragments = fragmentTransportObject(input, { mtu_bytes: 220 });

    assert.ok(fragments.length > 1);
    for (const fragment of fragments) {
      assert.equal(fragment.object_id, input.object_id);
      assert.equal(fragment.envelope_digest, input.envelope_digest);
    }

    const outcome = reassembleTransportFragments(fragments);
    assert.equal(outcome.kind, 'complete');
    if (outcome.kind !== 'complete') {
      return;
    }

    assert.equal(outcome.object.envelope_digest, input.envelope_digest);
    assert.equal(
      verifyObjectBytesAgainstEnvelopeDigest(outcome.object.object_bytes, input.envelope_digest),
      true,
    );
    const json = new TextDecoder().decode(outcome.object.object_bytes);
    assert.equal(json, canonicalAuthenticatedEnvelopeJson(envelope));
    assert.equal(computeEnvelopeDigest(envelope), input.envelope_digest);
  });

  it('reassembles correctly when fragments arrive out of order with duplicates', () => {
    const envelope = largeEnvelope(640);
    const input = fragmentableFromEnvelope(envelope);
    const fragments = [...fragmentTransportObject(input, { mtu_bytes: 220 })];

    assert.ok(fragments.length >= 3);
    const shuffled = [...fragments].reverse();
    shuffled.push(fragments[0]!, fragments[Math.floor(fragments.length / 2)]!);
    let buffer = createFragmentReassemblyBuffer();
    for (const fragment of shuffled) {
      const step = ingestTransportFragment(buffer, fragment);
      assert.equal(step.outcome.kind, 'accepted');
      if (step.outcome.kind === 'accepted' && step.outcome.duplicate) {
        assert.ok(true);
      }
      buffer = step.buffer;
    }

    const outcome = tryReassembleTransportObject(buffer);
    assert.equal(outcome.kind, 'complete');
    if (outcome.kind !== 'complete') {
      return;
    }
    assert.deepEqual(
      Array.from(outcome.object.object_bytes),
      Array.from(input.object_bytes),
    );
  });

  it('never delivers a partial or corrupt object when a fragment is missing', () => {
    const envelope = largeEnvelope(500);
    const input = fragmentableFromEnvelope(envelope);
    const fragments = fragmentTransportObject(input, { mtu_bytes: 220 });
    assert.ok(fragments.length >= 2);

    let buffer = createFragmentReassemblyBuffer();
    for (const fragment of fragments.slice(0, -1)) {
      buffer = ingestTransportFragment(buffer, fragment).buffer;
    }

    const missing = missingTransportFragmentIndices(buffer);
    assert.deepEqual(missing, [fragments.length - 1]);

    const incomplete = tryReassembleTransportObject(buffer);
    assert.equal(incomplete.kind, 'incomplete');
    if (incomplete.kind === 'incomplete') {
      assert.equal(incomplete.missing_fragment_indices.length, 1);
    }

    const corruptSlice = fragments.at(-1)!;
    const tampered = Object.freeze({
      ...corruptSlice,
      payload_slice: new Uint8Array([0, 1, 2, ...(corruptSlice.payload_slice.slice(3))]),
    });
    const tamperedIngest = ingestTransportFragment(buffer, tampered);
    assert.equal(tamperedIngest.outcome.kind, 'rejected');
    if (tamperedIngest.outcome.kind === 'rejected') {
      assert.match(tamperedIngest.outcome.reason, /authenticator/);
    }
    const stillIncomplete = tryReassembleTransportObject(tamperedIngest.buffer);
    assert.equal(stillIncomplete.kind, 'incomplete');
  });
});