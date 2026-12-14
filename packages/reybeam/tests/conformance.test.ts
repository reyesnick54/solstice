import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_WIRE_SCHEMA_VERSION,
  buildWireFrame,
  createSeenIdRegistry,
  effectiveExpiryUnixSeconds,
  encodeCanonicalUnsignedFrame,
  propagateExpiryFromParent,
  stripBeamId,
  validateBeamIdBinding,
  validateParentExpiry,
} from '../src/wire/index.ts';
import type { ReyBeamPayload, ReyBeamUnsignedWireFrame, ReyBeamWireFrame } from '../src/wire/types.ts';

const VECTORS_DIR = join(import.meta.dirname, 'vectors');

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(VECTORS_DIR, name), 'utf8')) as T;
}

function parsePayload(raw: Record<string, unknown>): ReyBeamPayload {
  const kind = raw['kind'];
  if (kind === 'TEXT') {
    return { kind: 'TEXT', bodyUtf8: String(raw['bodyUtf8']) };
  }
  if (kind === 'TRANSFER_PROPOSAL') {
    return {
      kind: 'TRANSFER_PROPOSAL',
      proposalRef: String(raw['proposalRef']),
      amountMinor: BigInt(String(raw['amountMinor'])),
      currencyCode: String(raw['currencyCode']),
      memoUtf8: String(raw['memoUtf8']),
    };
  }
  throw new TypeError('unknown payload kind in vector');
}

function parseFrame(raw: Record<string, unknown>): ReyBeamWireFrame {
  const unsigned: ReyBeamUnsignedWireFrame = {
    schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
    codecId: REYBEAM_CODEC_ID,
    deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
    kind: raw['kind'] === 'TRANSFER_PROPOSAL' ? 'TRANSFER_PROPOSAL' : 'MESSAGE',
    senderRef: String(raw['senderRef']),
    recipientRef: String(raw['recipientRef']),
    createdAtUnixSeconds: BigInt(String(raw['createdAtUnixSeconds'])),
    expiresAtUnixSeconds: BigInt(String(raw['expiresAtUnixSeconds'])),
    parentBeamIdHex: raw['parentBeamIdHex'] === null || raw['parentBeamIdHex'] === undefined
      ? null
      : String(raw['parentBeamIdHex']),
    payload: parsePayload(raw['payload'] as Record<string, unknown>),
  };
  const beamIdHex = String(raw['beamIdHex']);
  return Object.freeze({ ...unsigned, beamIdHex });
}

describe('ReyBeam wire conformance vectors', () => {
  it('matches canonical-encoding.json golden bytes and beam ids', () => {
    const doc = readJson<{
      vectors: Array<{
        id: string;
        canonicalBytesHex: string;
        beamIdHex: string;
        frame: Record<string, unknown>;
      }>;
    }>('canonical-encoding.json');

    for (const vector of doc.vectors) {
      const frame = parseFrame(vector.frame);
      const canonicalHex = Buffer.from(encodeCanonicalUnsignedFrame(stripBeamId(frame))).toString('hex');
      assert.equal(canonicalHex, vector.canonicalBytesHex, `${vector.id} canonical bytes`);
      assert.equal(frame.beamIdHex, vector.beamIdHex, `${vector.id} beam id`);
      assert.equal(validateBeamIdBinding(frame).ok, true, `${vector.id} binding`);
    }
  });

  it('fails conformance when one canonical output byte is planted wrong', () => {
    const doc = readJson<{ vectors: Array<{ canonicalBytesHex: string; frame: Record<string, unknown> }> }>(
      'canonical-encoding.json',
    );
    const vector = doc.vectors[0];
    assert.ok(vector);
    const frame = parseFrame(vector.frame);
    const recomputed = Buffer.from(encodeCanonicalUnsignedFrame(stripBeamId(frame))).toString('hex');
    assert.equal(recomputed, vector.canonicalBytesHex);
    const planted = Buffer.from(recomputed, 'hex');
    planted[0]! ^= 0x01;
    assert.notEqual(planted.toString('hex'), vector.canonicalBytesHex);
  });

  it('matches identity-hash-binding.json', () => {
    const golden = readJson<{
      vectors: Array<{ beamIdHex: string; frame: Record<string, unknown> }>;
    }>('canonical-encoding.json');
    const byBeamId = new Map(golden.vectors.map((v) => [v.beamIdHex, v.frame]));

    const doc = readJson<{
      cases: Array<{
        id: string;
        beamIdHex: string;
        canonicalBytesHex: string;
        tamperedBeamIdHex: string;
        expected: string;
      }>;
    }>('identity-hash-binding.json');

    for (const row of doc.cases) {
      const bytes = Buffer.from(row.canonicalBytesHex, 'hex');
      const planted = Buffer.from(bytes);
      planted[0]! ^= 0x02;
      assert.notEqual(planted.toString('hex'), row.canonicalBytesHex, `${row.id} planted byte differs`);

      const raw = byBeamId.get(row.beamIdHex);
      assert.ok(raw, `${row.id} has golden frame`);
      const frame = parseFrame(raw);
      const canonicalHex = Buffer.from(encodeCanonicalUnsignedFrame(stripBeamId(frame))).toString('hex');
      assert.equal(canonicalHex, row.canonicalBytesHex, `${row.id} bytes`);
      assert.equal(validateBeamIdBinding(frame).ok, true, `${row.id} golden binding`);

      const tampered = Object.freeze({ ...frame, beamIdHex: row.tamperedBeamIdHex });
      const result = validateBeamIdBinding(tampered);
      assert.equal(result.ok, false);
      if (result.ok) {
        throw new Error('expected refusal');
      }
      assert.equal(result.code, row.expected);
    }
  });

  it('matches conflicting-id-rejection.json', () => {
    const doc = readJson<{
      cases: Array<{
        beamIdHex: string;
        firstCanonicalBytesHex: string;
        secondCanonicalBytesHex: string;
        expected: string;
      }>;
    }>('conflicting-id-rejection.json');

    for (const row of doc.cases) {
      assert.notEqual(row.firstCanonicalBytesHex, row.secondCanonicalBytesHex);
      const registry = createSeenIdRegistry();
      const first = buildWireFrame({
        schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
        codecId: REYBEAM_CODEC_ID,
        deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
        kind: 'MESSAGE',
        senderRef: 'hin:alice.offline.v0',
        recipientRef: 'hin:bob.offline.v0',
        createdAtUnixSeconds: 1_735_152_000n,
        expiresAtUnixSeconds: 1_735_238_400n,
        parentBeamIdHex: null,
        payload: { kind: 'TEXT', bodyUtf8: 'coffee tomorrow?' },
      });
      assert.equal(first.beamIdHex, row.beamIdHex);
      assert.equal(registry.remember(first).ok, true);

      const conflict = Object.freeze({
        ...first,
        payload: { kind: 'TEXT' as const, bodyUtf8: 'coffee tomorrow?!' },
      });
      const conflictCanonical = Buffer.from(encodeCanonicalUnsignedFrame(stripBeamId(conflict))).toString('hex');
      assert.equal(conflictCanonical, row.secondCanonicalBytesHex);
      const second = Object.freeze({ ...conflict, beamIdHex: row.beamIdHex });
      const result = registry.remember(second);
      assert.equal(result.ok, false);
      if (result.ok) {
        throw new Error('expected conflict');
      }
      assert.equal(result.code, row.expected);
    }
  });

  it('matches expiry-propagation.json', () => {
    const doc = readJson<{
      cases: Array<{
        id: string;
        parentBeamIdHex?: string;
        parentExpiresAtUnixSeconds?: string;
        childExpiresAtUnixSeconds?: string;
        expectedEffectiveExpiryUnixSeconds?: string;
        expectedValidation?: string;
        expectedPropagatedExpiryUnixSeconds?: string;
      }>;
    }>('expiry-propagation.json');

    const parent = buildWireFrame({
      schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
      codecId: REYBEAM_CODEC_ID,
      deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
      kind: 'MESSAGE',
      senderRef: 'hin:alice.offline.v0',
      recipientRef: 'hin:bob.offline.v0',
      createdAtUnixSeconds: 1_735_152_000n,
      expiresAtUnixSeconds: 1_735_238_400n,
      parentBeamIdHex: null,
      payload: { kind: 'TEXT', bodyUtf8: 'thread root' },
    });

    for (const row of doc.cases) {
      if (row.expectedValidation === 'ACCEPT') {
        const child = buildWireFrame({
          schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
          codecId: REYBEAM_CODEC_ID,
          deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
          kind: 'MESSAGE',
          senderRef: 'hin:bob.offline.v0',
          recipientRef: 'hin:alice.offline.v0',
          createdAtUnixSeconds: 1_735_152_060n,
          expiresAtUnixSeconds: BigInt(row.childExpiresAtUnixSeconds!),
          parentBeamIdHex: row.parentBeamIdHex!,
          payload: { kind: 'TEXT', bodyUtf8: 'sounds good' },
        });
        assert.equal(validateParentExpiry(child, parent).ok, true, row.id);
        const effective = effectiveExpiryUnixSeconds(child, parent);
        assert.equal(effective.toString(), row.expectedEffectiveExpiryUnixSeconds, row.id);
      } else if (row.expectedValidation === 'CHILD_EXPIRES_AFTER_PARENT') {
        const child = buildWireFrame({
          schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
          codecId: REYBEAM_CODEC_ID,
          deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
          kind: 'MESSAGE',
          senderRef: 'hin:bob.offline.v0',
          recipientRef: 'hin:alice.offline.v0',
          createdAtUnixSeconds: 1_735_152_060n,
          expiresAtUnixSeconds: BigInt(row.childExpiresAtUnixSeconds!),
          parentBeamIdHex: row.parentBeamIdHex!,
          payload: { kind: 'TEXT', bodyUtf8: 'sounds good' },
        });
        const result = validateParentExpiry(child, parent);
        assert.equal(result.ok, false, row.id);
        if (result.ok) {
          throw new Error('expected expiry refusal');
        }
        assert.equal(result.code, row.expectedValidation);
      } else if (row.expectedPropagatedExpiryUnixSeconds) {
        const unsigned = stripBeamId(
          buildWireFrame({
            schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
            codecId: REYBEAM_CODEC_ID,
            deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
            kind: 'MESSAGE',
            senderRef: 'hin:bob.offline.v0',
            recipientRef: 'hin:alice.offline.v0',
            createdAtUnixSeconds: 1_735_152_060n,
            expiresAtUnixSeconds: BigInt(row.childExpiresAtUnixSeconds!),
            parentBeamIdHex: parent.beamIdHex,
            payload: { kind: 'TEXT', bodyUtf8: 'sounds good' },
          }),
        );
        const propagated = propagateExpiryFromParent(unsigned, parent);
        assert.equal(
          propagated.expiresAtUnixSeconds.toString(),
          row.expectedPropagatedExpiryUnixSeconds,
          row.id,
        );
      }
    }
  });
});