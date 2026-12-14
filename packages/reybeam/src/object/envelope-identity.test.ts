import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ReyBeamEnvelopeDigestError,
  canonicalAuthenticatedEnvelopeJson,
  computeEnvelopeDigest,
  deriveEnvelopeIdentity,
  deriveReyBeamObjectKey,
  detectEnvelopeDigestConflict,
  envelopeDigestMaterial,
} from './envelope-identity.ts';
import {
  REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
  asAuthenticatedOriginIdentity,
  asReyBeamObjectId,
  type ReyBeamAuthenticatedEnvelope,
} from './types.ts';

class SeededRng {
  #state: number;
  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.#state = this.seed || 0x9e3779b9;
  }

  nextU32(): number {
    this.#state = (this.#state + 0x6d2b79f5) >>> 0;
    let t = this.#state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0);
  }

  string(minLen: number, maxLen: number): string {
    const len = minLen + (this.nextU32() % (maxLen - minLen + 1));
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789-/_';
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += alphabet[this.nextU32() % alphabet.length]!;
    }
    return out;
  }

  child(label: string): SeededRng {
    let mix = this.seed;
    for (let i = 0; i < label.length; i += 1) {
      mix = Math.imul(mix ^ label.charCodeAt(i), 0x01000193);
    }
    return new SeededRng(mix >>> 0);
  }
}

function forEachCase(seed: number, count: number, body: (rng: SeededRng, index: number) => void): void {
  const root = new SeededRng(seed);
  for (let index = 0; index < count; index += 1) {
    body(root.child(`case:${index}`), index);
  }
}

function envelopeFromRng(
  rng: SeededRng,
  origin: ReturnType<typeof asAuthenticatedOriginIdentity>,
  objectId: ReturnType<typeof asReyBeamObjectId>,
): ReyBeamAuthenticatedEnvelope {
  return Object.freeze({
    schemaVersion: REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
    objectId,
    payload: Object.freeze({
      body: rng.string(4, 80),
      kind: rng.string(3, 12),
      nonce: rng.string(6, 16),
    }),
    authentication: Object.freeze({
      originIdentity: origin,
      proofType: 'simulation-mac',
      proof: rng.string(16, 48),
    }),
  });
}

describe('ReyBeam envelope deduplication identity', () => {
  it('rejects payload-only digest scope', () => {
    const envelope = envelopeFromRng(
      new SeededRng(1),
      asAuthenticatedOriginIdentity('origin:fixed'),
      asReyBeamObjectId('obj:fixed'),
    );
    assert.throws(
      () => computeEnvelopeDigest(envelope, 'PAYLOAD_ONLY'),
      (error: unknown) => {
        assert.ok(error instanceof ReyBeamEnvelopeDigestError);
        assert.equal(error.code, 'PAYLOAD_ONLY_DIGEST_FORBIDDEN');
        return true;
      },
    );
  });

  it('rejects envelopes that carry digest fields', () => {
    const base = envelopeFromRng(
      new SeededRng(2),
      asAuthenticatedOriginIdentity('origin:digest-field'),
      asReyBeamObjectId('obj:digest-field'),
    );
    const tampered = {
      ...base,
      envelope_digest: 'deadbeef',
    } as ReyBeamAuthenticatedEnvelope & { envelope_digest: string };
    assert.throws(
      () => deriveEnvelopeIdentity(tampered),
      (error: unknown) => {
        assert.ok(error instanceof ReyBeamEnvelopeDigestError);
        assert.equal(error.code, 'SELF_REFERENTIAL_DIGEST_FIELD');
        return true;
      },
    );
  });

  it('property: identical authenticated content yields identical key and digest', () => {
    forEachCase(0x907bea0, 200, (rng) => {
      const envelope = envelopeFromRng(
        rng,
        asAuthenticatedOriginIdentity(`origin:${rng.string(8, 24)}`),
        asReyBeamObjectId(`obj:${rng.string(6, 20)}`),
      );
      const first = deriveEnvelopeIdentity(envelope);
      const second = deriveEnvelopeIdentity(envelope);
      assert.deepEqual(first.objectKey, second.objectKey);
      assert.equal(first.envelopeDigest, second.envelopeDigest);
      assert.equal(deriveReyBeamObjectKey(envelope).originIdentity, envelope.authentication.originIdentity);
      assert.equal(deriveReyBeamObjectKey(envelope).objectId, envelope.objectId);
    });
  });

  it('property: same object_id with different authenticated content yields different digest (conflict detectable)', () => {
    forEachCase(0xc0ff1c7, 200, (rng) => {
      const origin = asAuthenticatedOriginIdentity(`origin:${rng.string(10, 18)}`);
      const objectId = asReyBeamObjectId(`obj:${rng.string(10, 18)}`);
      const left = envelopeFromRng(rng.child('left'), origin, objectId);
      const right = envelopeFromRng(rng.child('right'), origin, objectId);
      if (canonicalAuthenticatedEnvelopeJson(left) === canonicalAuthenticatedEnvelopeJson(right)) {
        return;
      }
      assert.notEqual(computeEnvelopeDigest(left), computeEnvelopeDigest(right));
      assert.equal(detectEnvelopeDigestConflict(left, right), true);
    });
  });

  it('property: digest material never embeds the computed digest', () => {
    forEachCase(0x5e1fde, 200, (rng) => {
      const envelope = envelopeFromRng(
        rng,
        asAuthenticatedOriginIdentity(`origin:${rng.string(8, 20)}`),
        asReyBeamObjectId(`obj:${rng.string(5, 22)}`),
      );
      const digest = computeEnvelopeDigest(envelope);
      const material = envelopeDigestMaterial(envelope);
      assert.equal(material.includes(digest), false);
      assert.equal(canonicalAuthenticatedEnvelopeJson(envelope).includes(digest), false);
    });
  });
});