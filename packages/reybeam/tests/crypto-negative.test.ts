import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { describe, it } from 'node:test';

import { addMs } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { cborMap } from '../src/codec/cbor.ts';
import {
  COSE_ALG_A256GCM,
  COSE_ALG_EDDSA,
  CoseProfileError,
  REYBEAM_COSE_PROFILE,
  REYBEAM_DOMAIN_SEPARATOR,
  buildReyBeamProtectedHeaders,
  decodeCoseEncrypt0,
  decodeCoseSign1,
  encodeCoseEncrypt0,
  encodeCoseSign1,
} from '../src/codec/cose-profile.ts';
import {
  issueReyBeamAgentCapabilityTokenForTests,
  verifyReyBeamAgentCapabilityToken,
} from '../src/gateway/capability-token.ts';
import { isMessagingContentEndToEndEncrypted } from '../src/messaging/envelope.ts';
import {
  openSealedMessagingPayloadB64,
  sealMessagingPayloadB64,
} from '../src/messaging/sealed-payload.ts';
import {
  REYBEAM_SETTLEMENT_STAMP_VERSION,
  signSettlementStamp,
  verifySettlementStampSignature,
} from '../src/settlement/settlement-stamp.ts';
import {
  createSeenIdRegistry,
  validateParentExpiry,
} from '../src/wire/validate.ts';
import { buildWireFrame } from '../src/wire/index.ts';
import type { ReyBeamUnsignedWireFrame, ReyBeamWireFrame } from '../src/wire/types.ts';
import {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_WIRE_SCHEMA_VERSION,
} from '../src/wire/constants.ts';
import {
  ReyBeamTransportFrameError,
  buildTransportFrameCoseSign1,
  buildTransportFrameSign1Payload,
  coseSign1ToBeSigned,
  decodeReyBeamTransportFrame,
  encodeReyBeamTransportFrame,
  verifyReyBeamTransportFrameSignature,
  type ReyBeamTransportFrameMaterial,
  type ReyBeamTransportFrameSigner,
  type ReyBeamTransportFrameVerifier,
} from '../src/transport/cose-transport-frame.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectId, asReyBeamObjectKey } from '../src/ids.ts';
import { REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION } from '../src/transport/cose-transport-frame.ts';

const NOW = asUtcInstant('2026-12-17T12:00:00.000Z');
const CAPABILITY_SECRET = 'reybeam-crypto-negative-capability-secret';
const IDENTITY_A = 'idn_crypto_a';
const IDENTITY_B = 'idn_crypto_b';
const DEVICE_A = 'dev_crypto_a';
const DEVICE_B = 'dev_crypto_b';
const STAMP_KEY = 'reybeam-crypto-negative-stamp-key';
const SEALING_SECRET = 'reybeam-crypto-negative-seal-secret';

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function createEd25519TransportFrameSigningPair(): Readonly<{
  signer: ReyBeamTransportFrameSigner;
  verifier: ReyBeamTransportFrameVerifier;
  altVerifier: ReyBeamTransportFrameVerifier;
}> {
  const primary = generateKeyPairSync('ed25519');
  const other = generateKeyPairSync('ed25519');
  const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);

  const signer: ReyBeamTransportFrameSigner = Object.freeze({
    sign(material: ReyBeamTransportFrameMaterial): Uint8Array {
      const signPayload = buildTransportFrameSign1Payload(material.header, material.payload);
      const toSign = coseSign1ToBeSigned(protectedHeaders, signPayload);
      const signature = sign(null, Buffer.from(toSign), primary.privateKey);
      return buildTransportFrameCoseSign1(material, new Uint8Array(signature));
    },
  });

  const makeVerifier = (publicKey: ReturnType<typeof generateKeyPairSync>['publicKey']): ReyBeamTransportFrameVerifier =>
    Object.freeze({
      verify(frame) {
        const signParts = decodeCoseSign1(frame.cose_signature, REYBEAM_COSE_PROFILE);
        const signPayload = buildTransportFrameSign1Payload(frame.header, frame.payload);
        if (hex(signParts.payload ?? new Uint8Array(0)) !== hex(signPayload)) {
          return false;
        }
        const toSign = coseSign1ToBeSigned(signParts.protectedHeaders, signPayload);
        return verify(null, Buffer.from(toSign), publicKey, Buffer.from(signParts.signature));
      },
    });

  return Object.freeze({
    signer,
    verifier: makeVerifier(primary.publicKey),
    altVerifier: makeVerifier(other.publicKey),
  });
}

function sampleTransportMaterial(): ReyBeamTransportFrameMaterial {
  return Object.freeze({
    header: Object.freeze({
      version: REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION,
      object_key: asReyBeamObjectKey('origin:crypto-negative|obj:1'),
      fragment_index: 0,
      fragment_count: 1,
    }),
    payload: Uint8Array.from([0x01, 0x02, 0x03]),
  });
}

function unsignedWireFrame(expiresAtUnixSeconds: bigint): ReyBeamUnsignedWireFrame {
  return Object.freeze({
    schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
    codecId: REYBEAM_CODEC_ID,
    deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
    kind: 'MESSAGE',
    senderRef: 'sender.crypto',
    recipientRef: 'recipient.crypto',
    createdAtUnixSeconds: 1_735_228_800n,
    expiresAtUnixSeconds,
    parentBeamIdHex: null,
    payload: Object.freeze({ kind: 'TEXT', bodyUtf8: 'crypto-negative' }),
  });
}

function sampleAuthority() {
  return Object.freeze({
    authorityId: 'ea_crypto_neg_1',
    actionType: 'REYBEAM_OFFLINE_TRANSFER_SETTLEMENT',
    accountId: 'acct_sender_1',
    intentId: 'reybeam:settle:obj-crypto-1',
    idempotencyKey: 'idem_crypto_1',
    amountMinorUnits: '5000',
    amountCurrency: 'USD',
    issuedAt: NOW,
    expiresAt: addMs(NOW, 15n * 60n * 1000n),
    signature: '00'.repeat(32),
  });
}

describe('ReyBeam COSE hardening (negative vectors)', () => {
  it('rejects algorithm downgrade from sign purpose to encrypt algorithm in protected headers', () => {
    const badHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'encrypt', COSE_ALG_A256GCM);
    const encoded = encodeCoseSign1({
      protectedHeaders: badHeaders,
      unprotectedHeaders: cborMap({}),
      payload: new Uint8Array([1]),
      signature: new Uint8Array(64),
    });
    assert.throws(() => decodeCoseSign1(encoded, REYBEAM_COSE_PROFILE), CoseProfileError);
  });

  it('rejects domain separator substitution in protected headers', () => {
    const headers = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);
    const tampered = cborMap({
      ...Object.fromEntries([...headers.entries()]),
      '257': 'attacker.sunrey.v1',
    });
    const encoded = encodeCoseSign1({
      protectedHeaders: tampered,
      unprotectedHeaders: cborMap({}),
      payload: null,
      signature: new Uint8Array([0]),
    });
    assert.throws(() => decodeCoseSign1(encoded, REYBEAM_COSE_PROFILE), (error: unknown) => {
      assert.ok(error instanceof CoseProfileError);
      assert.match(error.message, /domain separator mismatch/);
      return true;
    });
  });

  it('rejects encrypt structures that declare a signing-only domain separator mismatch', () => {
    const headers = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'encrypt', COSE_ALG_A256GCM);
    const tampered = cborMap({
      ...Object.fromEntries([...headers.entries()]),
      '257': `not-${REYBEAM_DOMAIN_SEPARATOR}`,
    });
    const encoded = encodeCoseEncrypt0({
      protectedHeaders: tampered,
      unprotectedHeaders: cborMap({}),
      ciphertext: new Uint8Array([9]),
    });
    assert.throws(() => decodeCoseEncrypt0(encoded, REYBEAM_COSE_PROFILE), CoseProfileError);
  });

  it('simulation sealing is deterministic (no per-message nonce); identical plaintext yields identical COSE bytes', () => {
    const first = sealMessagingPayloadB64(SEALING_SECRET, 'replay-plaintext');
    const second = sealMessagingPayloadB64(SEALING_SECRET, 'replay-plaintext');
    assert.equal(first, second);
    const bytes = Buffer.from(first, 'base64');
    assert.equal(isMessagingContentEndToEndEncrypted(bytes), true);
    const opened = openSealedMessagingPayloadB64(SEALING_SECRET, first);
    assert.equal(opened.ok, true);
    if (opened.ok) {
      assert.equal(opened.plaintextUtf8, 'replay-plaintext');
    }
  });

  it('rejects opened simulation ciphertext when the shared secret does not match (key confusion)', () => {
    const sealed = sealMessagingPayloadB64(SEALING_SECRET, 'secret-body');
    const opened = openSealedMessagingPayloadB64('wrong-secret', sealed);
    assert.equal(opened.ok, false);
    if (!opened.ok) {
      assert.equal(opened.code, 'MAC_INVALID');
    }
  });

  it('rejects transport frame COSE signatures under a different device public key', () => {
    const { signer, altVerifier } = createEd25519TransportFrameSigningPair();
    const frame = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(sampleTransportMaterial(), signer));
    assert.throws(
      () => verifyReyBeamTransportFrameSignature(frame, altVerifier),
      ReyBeamTransportFrameError,
    );
  });

  it('rejects bit-flipped Ed25519 transport signatures (malleability resistance via verifier)', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const frame = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(sampleTransportMaterial(), signer));
    const badSig = Uint8Array.from(frame.cose_signature);
    const flipIndex = badSig.length - 3;
    assert.ok(flipIndex >= 0);
    badSig[flipIndex] = (badSig[flipIndex] ?? 0) ^ 0x01;
    const tampered = Object.freeze({ ...frame, cose_signature: badSig });
    assert.throws(
      () => verifyReyBeamTransportFrameSignature(tampered, verifier),
      ReyBeamTransportFrameError,
    );
  });

  it('rejects transplanting a COSE signature blob across transport frames', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const frameA = decodeReyBeamTransportFrame(
      encodeReyBeamTransportFrame(sampleTransportMaterial(), signer),
    );
    const materialB = Object.freeze({
      ...sampleTransportMaterial(),
      payload: Uint8Array.from([0xff, 0xfe]),
    });
    const frameB = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(materialB, signer));
    const swapped = Object.freeze({ ...frameB, cose_signature: frameA.cose_signature });
    assert.throws(
      () => verifyReyBeamTransportFrameSignature(swapped, verifier),
      ReyBeamTransportFrameError,
    );
  });

  it('rejects settlement stamps signed under a different stamp key', () => {
    const stamp = signSettlementStamp(STAMP_KEY, {
      stamp_version: REYBEAM_SETTLEMENT_STAMP_VERSION,
      envelope_digest: asReyBeamEnvelopeDigest('b'.repeat(64)),
      object_id: asReyBeamObjectId('obj-stamp-1'),
      intent_id: 'intent-stamp-1',
      evidence_record_id: 'evr-stamp-1',
      journal_id: 'jrnl-stamp-1',
      authority: sampleAuthority(),
    });
    assert.equal(verifySettlementStampSignature(STAMP_KEY, stamp), true);
    assert.equal(verifySettlementStampSignature('other-stamp-key', stamp), false);
  });

  it('rejects replayed settlement stamp material bound to a different envelope digest', () => {
    const stamp = signSettlementStamp(STAMP_KEY, {
      stamp_version: REYBEAM_SETTLEMENT_STAMP_VERSION,
      envelope_digest: asReyBeamEnvelopeDigest('c'.repeat(64)),
      object_id: asReyBeamObjectId('obj-stamp-2'),
      intent_id: 'intent-stamp-2',
      evidence_record_id: 'evr-stamp-2',
      journal_id: 'jrnl-stamp-2',
      authority: sampleAuthority(),
    });
    const replayed = Object.freeze({
      ...stamp,
      envelope_digest: asReyBeamEnvelopeDigest('d'.repeat(64)),
    });
    assert.equal(verifySettlementStampSignature(STAMP_KEY, replayed), false);
  });

  it('rejects agent capability tokens when identity or device binding does not match the authenticated subject', () => {
    const token = issueReyBeamAgentCapabilityTokenForTests({
      identityId: IDENTITY_A,
      deviceId: DEVICE_A,
      allowedActions: ['MESSAGING_SEND'],
      issuedAt: NOW,
      expiresAt: addMs(NOW, 60n * 60n * 1000n),
      signingSecretUtf8: CAPABILITY_SECRET,
    });
    const wrongIdentity = verifyReyBeamAgentCapabilityToken({
      token,
      signingSecretUtf8: CAPABILITY_SECRET,
      now: NOW,
      revokedTokenIds: new Set(),
      expectedIdentityId: IDENTITY_B,
      expectedDeviceId: DEVICE_A,
      requestedAction: 'MESSAGING_SEND',
    });
    assert.equal(wrongIdentity.ok, false);
    const wrongDevice = verifyReyBeamAgentCapabilityToken({
      token,
      signingSecretUtf8: CAPABILITY_SECRET,
      now: NOW,
      revokedTokenIds: new Set(),
      expectedIdentityId: IDENTITY_A,
      expectedDeviceId: DEVICE_B,
      requestedAction: 'MESSAGING_SEND',
    });
    assert.equal(wrongDevice.ok, false);
  });

  it('rejects capability tokens re-signed under an attacker-controlled HMAC key', () => {
    const token = issueReyBeamAgentCapabilityTokenForTests({
      identityId: IDENTITY_A,
      deviceId: DEVICE_A,
      allowedActions: ['MESSAGING_SEND'],
      issuedAt: NOW,
      expiresAt: addMs(NOW, 60n * 60n * 1000n),
      signingSecretUtf8: CAPABILITY_SECRET,
    });
    const result = verifyReyBeamAgentCapabilityToken({
      token,
      signingSecretUtf8: 'attacker-controlled-secret',
      now: NOW,
      revokedTokenIds: new Set(),
      expectedIdentityId: IDENTITY_A,
      expectedDeviceId: DEVICE_A,
      requestedAction: 'MESSAGING_SEND',
    });
    assert.equal(result.ok, false);
  });

  it('rejects wire frames whose expiry window is not capped by the parent deadline', () => {
    const parent = buildWireFrame(unsignedWireFrame(1_735_238_400n));
    const childUnsigned = unsignedWireFrame(1_735_248_800n);
    const child = buildWireFrame(
      Object.freeze({
        ...childUnsigned,
        parentBeamIdHex: parent.beamIdHex,
      }),
    );
    const result = validateParentExpiry(child, parent);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'CHILD_EXPIRES_AFTER_PARENT');
    }
  });

  it('rejects wire-frame identity replay with conflicting canonical bytes under the same beam id', () => {
    const registry = createSeenIdRegistry();
    const frameA = buildWireFrame(unsignedWireFrame(1_735_238_400n));
    const first = registry.remember(frameA);
    assert.equal(first.ok, true);

    const alteredUnsigned: ReyBeamUnsignedWireFrame = Object.freeze({
      ...unsignedWireFrame(1_735_238_400n),
      payload: Object.freeze({ kind: 'TEXT', bodyUtf8: 'tampered-body' }),
    });
    const frameB: ReyBeamWireFrame = Object.freeze({
      ...buildWireFrame(alteredUnsigned),
      beamIdHex: frameA.beamIdHex,
    });
    const replay = registry.remember(frameB);
    assert.equal(replay.ok, false);
    if (!replay.ok) {
      assert.equal(replay.code, 'CONFLICTING_BEAM_ID');
    }
  });
});