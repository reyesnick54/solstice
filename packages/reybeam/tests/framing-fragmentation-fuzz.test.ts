import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { hmacSha256Hex } from '@solstice/security';

import { CborDecodeError, cborMap, encodeCanonicalCbor } from '../src/codec/cbor.ts';
import {
  buildReyBeamProtectedHeaders,
  COSE_ALG_EDDSA,
  decodeCoseSign1,
  encodeCoseSign1,
  REYBEAM_COSE_PROFILE,
} from '../src/codec/cose-profile.ts';
import {
  asReyBeamBundleId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
  type ReyBeamEnvelopeDigest,
} from '../src/ids.ts';
import {
  canonicalAuthenticatedEnvelopeJson,
  computeEnvelopeDigest,
  deriveEnvelopeIdentity,
} from '../src/object/envelope-identity.ts';
import {
  REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
  asAuthenticatedOriginIdentity,
  asReyBeamObjectId as asObjectEnvelopeId,
  type ReyBeamAuthenticatedEnvelope,
} from '../src/object/types.ts';
import { createSeededRng } from '../src/testing/fault-sim.ts';
import {
  buildTransportFrameCoseSign1,
  buildTransportFrameSign1Payload,
  coseSign1ToBeSigned,
  decodeReyBeamTransportFrame,
  encodeReyBeamTransportFrame,
  encodeTransportFrameHeaderMap,
  ReyBeamTransportFrameError,
  verifyReyBeamTransportFrameSignature,
  type ReyBeamTransportFrame,
  type ReyBeamTransportFrameMaterial,
  type ReyBeamTransportFrameSigner,
  type ReyBeamTransportFrameVerifier,
} from '../src/transport/cose-transport-frame.ts';
import {
  createFragmentReassemblyBuffer,
  decodeTransportFragment,
  encodeTransportFragment,
  envelopeBytesFromAuthenticatedEnvelope,
  fragmentTransportObject,
  ingestTransportFragment,
  REYBEAM_FRAGMENT_AUTHENTICATOR_DOMAIN,
  REYBEAM_FRAGMENT_SCHEMA_VERSION,
  ReyBeamFragmentError,
  reassembleTransportFragments,
  tryReassembleTransportObject,
  verifyObjectBytesAgainstEnvelopeDigest,
  type FragmentableTransportObject,
  type ReyBeamTransportFragment,
} from '../src/transport/fragment.ts';
import { encodeBytes, encodeString, encodeU32 } from '../src/wire/codec.ts';
import { fragmentTransportObject as fragmentWirePayload, reassembleTransportFragments as reassembleWireFrames } from '../src/transport/fragmentation.ts';
import { REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT } from '../src/transport/limits.ts';

const FUZZ_SEED = 0x604e_f00d;
const FUZZ_ITERATIONS = 320;

function largeEnvelope(byteCount: number): ReyBeamAuthenticatedEnvelope {
  const body = 'p'.repeat(byteCount);
  return Object.freeze({
    schemaVersion: REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
    objectId: asObjectEnvelopeId('obj-fuzz-wave0'),
    payload: Object.freeze({
      kind: 'simulated-sealed-payload',
      body,
    }),
    authentication: Object.freeze({
      originIdentity: asAuthenticatedOriginIdentity('origin:fuzz-device'),
      proofType: 'simulation-mac',
      proof: 'fuzz-proof-anchor',
    }),
  });
}

function fragmentableFromEnvelope(envelope: ReyBeamAuthenticatedEnvelope): FragmentableTransportObject {
  const identity = deriveEnvelopeIdentity(envelope);
  return Object.freeze({
    object_id: asReyBeamObjectId(envelope.objectId),
    envelope_digest: asReyBeamEnvelopeDigest(identity.envelopeDigest),
    object_bytes: envelopeBytesFromAuthenticatedEnvelope(envelope),
  });
}

function flipRandomByte(input: Uint8Array, rng: () => number): Uint8Array {
  if (input.length === 0) {
    return input;
  }
  const out = Uint8Array.from(input);
  const index = rng() % out.length;
  const prior = out[index] ?? 0;
  out[index] = prior ^ (1 + (rng() % 255));
  return out;
}

function truncateBytes(input: Uint8Array, length: number): Uint8Array {
  return input.subarray(0, Math.max(0, Math.min(length, input.length)));
}

function resignFragmentPayload(
  fragment: ReyBeamTransportFragment,
  payload_slice: Uint8Array,
): ReyBeamTransportFragment {
  const unsigned = {
    object_id: fragment.object_id,
    envelope_digest: fragment.envelope_digest,
    fragment_index: fragment.fragment_index,
    fragment_count: fragment.fragment_count,
    payload_slice,
  };
  const body = new Uint8Array(
    Buffer.concat([
      encodeU32(REYBEAM_FRAGMENT_SCHEMA_VERSION),
      encodeString(unsigned.object_id),
      encodeString(unsigned.envelope_digest),
      encodeU32(unsigned.fragment_index),
      encodeU32(unsigned.fragment_count),
      encodeBytes(unsigned.payload_slice),
    ]),
  );
  const fragment_authenticator = hmacSha256Hex(
    `${REYBEAM_FRAGMENT_AUTHENTICATOR_DOMAIN}|${unsigned.envelope_digest}`,
    Buffer.from(body),
  );
  return Object.freeze({
    schema_version: REYBEAM_FRAGMENT_SCHEMA_VERSION,
    ...unsigned,
    fragment_authenticator,
  });
}

function assertReassemblySafe(
  expectedDigest: ReyBeamEnvelopeDigest,
  expectedBytes: Uint8Array,
  outcome: ReturnType<typeof tryReassembleTransportObject>,
): void {
  if (outcome.kind === 'complete') {
    assert.equal(outcome.object.envelope_digest, expectedDigest);
    assert.equal(
      verifyObjectBytesAgainstEnvelopeDigest(outcome.object.object_bytes, expectedDigest),
      true,
    );
    assert.deepEqual(Array.from(outcome.object.object_bytes), Array.from(expectedBytes));
    return;
  }
  assert.ok(outcome.kind === 'incomplete' || outcome.kind === 'integrity_failure');
}

function createEd25519TransportFrameSigningPair(): Readonly<{
  signer: ReyBeamTransportFrameSigner;
  verifier: ReyBeamTransportFrameVerifier;
}> {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);

  const signer: ReyBeamTransportFrameSigner = Object.freeze({
    sign(material: ReyBeamTransportFrameMaterial): Uint8Array {
      const signPayload = buildTransportFrameSign1Payload(material.header, material.payload);
      const toSign = coseSign1ToBeSigned(protectedHeaders, signPayload);
      const signature = sign(null, Buffer.from(toSign), privateKey);
      return buildTransportFrameCoseSign1(material, new Uint8Array(signature));
    },
  });

  const verifier: ReyBeamTransportFrameVerifier = Object.freeze({
    verify(frame: ReyBeamTransportFrame): boolean {
      const signParts = decodeCoseSign1(frame.cose_signature, REYBEAM_COSE_PROFILE);
      const signPayload = buildTransportFrameSign1Payload(frame.header, frame.payload);
      const toSign = coseSign1ToBeSigned(signParts.protectedHeaders, signPayload);
      return verify(null, Buffer.from(toSign), publicKey, Buffer.from(signParts.signature));
    },
  });

  return Object.freeze({ signer, verifier });
}

describe('ReyBeam framing and fragmentation fuzz', () => {
  it('rejects conflicting duplicate wire-frame payloads for the same fragment index', () => {
    const digest = asReyBeamEnvelopeDigest(computeEnvelopeDigest(largeEnvelope(64)));
    const payload = Uint8Array.from(Buffer.alloc(180, 0xcd));
    const set = fragmentWirePayload(
      {
        bundle_id: asReyBeamBundleId('bundle:fuzz-dup'),
        object_id: asReyBeamObjectId('rbobj:fuzz-dup'),
        envelope_digest: digest,
        payload,
        max_fragment_payload_bytes: 64,
      },
      {
        hop_remaining: 1,
        ingress_domain: asReyBeamDomain('device.alice.offline'),
        egress_domain: asReyBeamDomain('device.bob.offline'),
        relay_node_domain: asReyBeamDomain('relay.mesh'),
        selected_profile: asReyBeamTransportProfile('ble-sim-v0'),
        transport_scope: 'LOCAL_QUEUED',
        observed_at: asUtcInstant('2026-12-17T12:00:00.000Z'),
      },
    );
    assert.ok(set.frames.length >= 2);
    const frame0 = set.frames[0]!;
    const conflicting = Object.freeze({
      ...frame0,
      payload: Uint8Array.from([0, 1, 2, 3, ...(frame0.payload.slice(4))]),
    });
    const outcome = reassembleWireFrames([frame0, conflicting, ...set.frames.slice(1)]);
    assert.equal(outcome.ok, false);
    if (outcome.ok) {
      return;
    }
    assert.equal(outcome.failure.code, 'FRAGMENT_INDEX_CONFLICT');
  });

  it('rejects wire reassembly when fragment_total exceeds the transport limit', () => {
    const digest = asReyBeamEnvelopeDigest('f'.repeat(64));
    const base = fragmentWirePayload(
      {
        bundle_id: asReyBeamBundleId('bundle:limit'),
        object_id: asReyBeamObjectId('rbobj:limit'),
        envelope_digest: digest,
        payload: Uint8Array.from([1, 2, 3]),
        max_fragment_payload_bytes: 64,
      },
      {
        hop_remaining: 1,
        ingress_domain: asReyBeamDomain('a'),
        egress_domain: asReyBeamDomain('b'),
        relay_node_domain: asReyBeamDomain('r'),
        selected_profile: asReyBeamTransportProfile('ble-sim-v0'),
        transport_scope: 'LOCAL_QUEUED',
        observed_at: asUtcInstant('2026-12-17T12:00:00.000Z'),
      },
    ).frames[0]!;
    const oversized = Object.freeze({
      ...base,
      fragment_total: REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT + 1,
      fragment_index: 0,
    });
    const outcome = reassembleWireFrames([oversized]);
    assert.equal(outcome.ok, false);
    if (outcome.ok) {
      return;
    }
    assert.equal(outcome.failure.code, 'FRAGMENT_TOTAL_EXCEEDED');
  });

  it('fuzzes HMAC transport fragments: corrupt, truncate, reorder, and duplicate', () => {
    const envelope = largeEnvelope(720 + 128);
    const input = fragmentableFromEnvelope(envelope);
    const fragments = [...fragmentTransportObject(input, { mtu_bytes: 220 })];
    assert.ok(fragments.length >= 3);

    const rng = createSeededRng(FUZZ_SEED);
    for (let i = 0; i < FUZZ_ITERATIONS; i += 1) {
      const encoded = encodeTransportFragment(fragments[rng() % fragments.length]!);
      const op = rng() % 5;
      let subject = encoded;
      if (op === 0) {
        subject = flipRandomByte(encoded, rng);
      } else if (op === 1) {
        subject = truncateBytes(encoded, rng() % (encoded.length + 1));
      } else if (op === 2) {
        subject = Uint8Array.from(rng() % 2 === 0 ? encoded : Buffer.alloc(8 + (rng() % 96), rng() & 0xff));
      }

      const mutated = Buffer.compare(Buffer.from(subject), Buffer.from(encoded)) !== 0;
      try {
        const decoded = decodeTransportFragment(subject);
        if (mutated) {
          const roundTrip = encodeTransportFragment(decoded);
          assert.notEqual(
            Buffer.compare(Buffer.from(roundTrip), Buffer.from(encoded)),
            0,
            `iteration ${i}: corrupted bytes decoded back to identical canonical encoding`,
          );
        }
      } catch (error) {
        assert.ok(
          error instanceof ReyBeamFragmentError || error instanceof TypeError,
          `iteration ${i}: expected clean fragment decode rejection, got ${String(error)}`,
        );
      }
    }

    for (let i = 0; i < 40; i += 1) {
      const shuffled = [...fragments].sort(() => (rng() % 3) - 1);
      if (rng() % 2 === 0) {
        shuffled.push(fragments[rng() % fragments.length]!);
      }
      let buffer = createFragmentReassemblyBuffer();
      let rejected = false;
      for (const fragment of shuffled) {
        const step = ingestTransportFragment(buffer, fragment);
        if (step.outcome.kind === 'rejected') {
          rejected = true;
          break;
        }
        buffer = step.buffer;
      }
      if (!rejected) {
        assertReassemblySafe(input.envelope_digest, input.object_bytes, tryReassembleTransportObject(buffer));
      }
    }

    const bulkOutcome = reassembleTransportFragments(fragments);
    assert.equal(bulkOutcome.kind, 'complete');
    if (bulkOutcome.kind === 'complete') {
      assert.equal(bulkOutcome.object.envelope_digest, input.envelope_digest);
      assert.equal(
        canonicalAuthenticatedEnvelopeJson(envelope),
        new TextDecoder().decode(bulkOutcome.object.object_bytes),
      );
    }
  });

  it('fuzzes conflicting duplicate HMAC fragments and oversize fragment_count', () => {
    const input = fragmentableFromEnvelope(largeEnvelope(400));
    const fragments = fragmentTransportObject(input, { mtu_bytes: 200 });
    assert.ok(fragments.length >= 2);

    const victim = fragments[0]!;
    const conflicting = resignFragmentPayload(
      victim,
      Uint8Array.from([9, 9, 9, ...(victim.payload_slice.slice(3))]),
    );
    let buffer = createFragmentReassemblyBuffer();
    buffer = ingestTransportFragment(buffer, victim).buffer;
    const dup = ingestTransportFragment(buffer, conflicting);
    assert.equal(dup.outcome.kind, 'rejected');
    if (dup.outcome.kind === 'rejected') {
      assert.match(dup.outcome.reason, /conflicting duplicate/);
    }
    assert.equal(tryReassembleTransportObject(dup.buffer).kind, 'incomplete');

    const overCount = Object.freeze({
      ...victim,
      fragment_count: REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT + 1,
      fragment_index: 0,
    });
    const overLimit = ingestTransportFragment(createFragmentReassemblyBuffer(), overCount);
    assert.equal(overLimit.outcome.kind, 'rejected');
    if (overLimit.outcome.kind === 'rejected') {
      assert.match(overLimit.outcome.reason, /exceeds maximum/);
    }
  });

  it('fuzzes COSE transport frames with malformed CBOR and corrupted signatures', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const material: ReyBeamTransportFrameMaterial = Object.freeze({
      header: Object.freeze({
        version: 1,
        object_key: asReyBeamObjectKey('origin:fuzz|obj:cose'),
        fragment_index: 1,
        fragment_count: 4,
      }),
      payload: Uint8Array.from(Buffer.alloc(96, 0x42)),
    });
    const valid = encodeReyBeamTransportFrame(material, signer);
    const rng = createSeededRng(FUZZ_SEED ^ 0xc05e);

    for (let i = 0; i < FUZZ_ITERATIONS; i += 1) {
      let subject = valid;
      const roll = rng() % 6;
      if (roll === 0) {
        subject = flipRandomByte(valid, rng);
      } else if (roll === 1) {
        subject = truncateBytes(valid, rng() % (valid.length + 1));
      } else if (roll === 2) {
        subject = Uint8Array.from(Buffer.alloc(16 + (rng() % 128), rng() & 0xff));
      } else if (roll === 3) {
        const decoded = decodeReyBeamTransportFrame(valid);
        const tampered = encodeCanonicalCbor(
          cborMap({
            header: encodeTransportFrameHeaderMap({
              ...decoded.header,
              fragment_index: (decoded.header.fragment_index + 1) % decoded.header.fragment_count,
            }),
            payload: decoded.payload,
            cose_signature: decoded.cose_signature,
          }),
        );
        subject = tampered;
      } else if (roll === 4) {
        const decoded = decodeReyBeamTransportFrame(valid);
        const badPayload = Uint8Array.from(decoded.payload);
        const payloadHead = badPayload[0];
        if (payloadHead !== undefined) {
          badPayload[0] = payloadHead ^ 0xff;
        }
        subject = encodeCanonicalCbor(
          cborMap({
            header: encodeTransportFrameHeaderMap(decoded.header),
            payload: badPayload,
            cose_signature: decoded.cose_signature,
          }),
        );
      } else {
        const decoded = decodeReyBeamTransportFrame(valid);
        const badSig = Uint8Array.from(decoded.cose_signature);
        const sigTailIndex = badSig.length - 1;
        const sigTail = badSig[sigTailIndex];
        if (sigTail !== undefined) {
          badSig[sigTailIndex] = sigTail ^ 0x80;
        }
        subject = encodeCanonicalCbor(
          cborMap({
            header: encodeTransportFrameHeaderMap(decoded.header),
            payload: decoded.payload,
            cose_signature: badSig,
          }),
        );
      }

      const mutated = Buffer.compare(Buffer.from(subject), Buffer.from(valid)) !== 0;
      try {
        const decoded = decodeReyBeamTransportFrame(subject);
        if (mutated) {
          assert.throws(
            () => verifyReyBeamTransportFrameSignature(decoded, verifier),
            ReyBeamTransportFrameError,
          );
        }
      } catch (error) {
        if (error instanceof assert.AssertionError) {
          throw error;
        }
        assert.ok(
          error instanceof ReyBeamTransportFrameError ||
            error instanceof CborDecodeError ||
            error instanceof TypeError,
          `iteration ${i}: expected clean COSE frame rejection, got ${String(error)}`,
        );
      }
    }
  });

  it('fuzzes wire-frame fragmentation with reorder, truncation, and duplicate attacks', () => {
    const digest = asReyBeamEnvelopeDigest(computeEnvelopeDigest(largeEnvelope(32)));
    const originalPayload = Uint8Array.from(Buffer.alloc(512, 0x7e));
    const set = fragmentWirePayload(
      {
        bundle_id: asReyBeamBundleId('bundle:fuzz-wire'),
        object_id: asReyBeamObjectId('rbobj:fuzz-wire'),
        envelope_digest: digest,
        payload: originalPayload,
        max_fragment_payload_bytes: 96,
      },
      {
        hop_remaining: 2,
        ingress_domain: asReyBeamDomain('device.sender'),
        egress_domain: asReyBeamDomain('device.recipient'),
        relay_node_domain: asReyBeamDomain('relay.fuzz'),
        selected_profile: asReyBeamTransportProfile('ble-sim-v0'),
        transport_scope: 'RELAY_STORED',
        observed_at: asUtcInstant('2026-12-18T08:00:00.000Z'),
      },
    );
    assert.ok(set.frames.length >= 3);

    const golden = reassembleWireFrames(set.frames);
    assert.equal(golden.ok, true);
    if (golden.ok) {
      assert.equal(golden.envelope_digest, digest);
      assert.deepEqual(Array.from(golden.payload), Array.from(originalPayload));
    }

    const rng = createSeededRng(FUZZ_SEED ^ 0x1ae);
    for (let i = 0; i < 64; i += 1) {
      const batch = [...set.frames];
      if (rng() % 3 === 0) {
        batch.splice(rng() % batch.length, 1);
      }
      if (rng() % 4 === 0) {
        batch.sort(() => (rng() % 3) - 1);
      }
      if (rng() % 5 === 0) {
        batch.push(set.frames[rng() % set.frames.length]!);
      }
      const outcome = reassembleWireFrames(batch);
      if (outcome.ok) {
        assert.equal(outcome.envelope_digest, digest);
        assert.deepEqual(Array.from(outcome.payload), Array.from(originalPayload));
      } else {
        assert.ok(
          outcome.failure.code === 'FRAGMENT_SET_INCOMPLETE' ||
            outcome.failure.code === 'FRAGMENT_INDEX_CONFLICT' ||
            outcome.failure.code === 'ENVELOPE_DIGEST_MISMATCH' ||
            outcome.failure.code === 'FRAGMENT_TOTAL_MISMATCH' ||
            outcome.failure.code === 'BUNDLE_ID_MISMATCH' ||
            outcome.failure.code === 'FRAGMENT_TOTAL_EXCEEDED',
        );
      }
    }
  });
});