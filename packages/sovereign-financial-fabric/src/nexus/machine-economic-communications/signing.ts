import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

import { M2M_PAYLOAD_COMMITMENT_DOMAIN, M2M_SIGNATURE_DOMAIN } from './constants.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';

const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function seedFromDeviceLabel(label: string): Uint8Array {
  return createHash('sha256').update(`SUNREY-NEXUS-M2M-DEV-SEED-v1:${label}`).digest();
}

export function ed25519FromSeed(seed: Uint8Array): {
  readonly privateKeyPkcs8: Buffer;
  readonly publicKeyHex: string;
} {
  if (seed.length !== 32) {
    throw new TypeError('Ed25519 seed must be 32 bytes');
  }
  const pkcs8 = Buffer.concat([PKCS8_PREFIX, Buffer.from(seed)]);
  const privateKey = createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' });
  const spki = createPublicKey(privateKey).export({ type: 'spki', format: 'der' });
  return {
    privateKeyPkcs8: pkcs8,
    publicKeyHex: Buffer.from(spki.subarray(spki.length - 32)).toString('hex'),
  };
}

export function payloadCommitmentMaterial(payload: unknown): string {
  return createHash('sha256')
    .update(M2M_PAYLOAD_COMMITMENT_DOMAIN)
    .update(JSON.stringify(payload))
    .digest('hex');
}

function signatureDigest(envelopeBinding: string): Buffer {
  return createHash('sha256').update(M2M_SIGNATURE_DOMAIN).update(envelopeBinding).digest();
}

export function signMachineEconomicEnvelope(
  seed: Uint8Array,
  bindingMaterial: {
    readonly envelopeId: string;
    readonly messageType: string;
    readonly profileId: string;
    readonly nonce: string;
    readonly payloadCommitment: string;
    readonly createdAt: string;
  },
): string {
  const material = JSON.stringify(bindingMaterial);
  const keys = ed25519FromSeed(seed);
  const digest = signatureDigest(material);
  const sig = sign(null, digest, createPrivateKey({ key: keys.privateKeyPkcs8, format: 'der', type: 'pkcs8' }));
  return Buffer.from(sig).toString('hex');
}

export function verifyMachineEconomicEnvelope(
  publicKeyHex: string,
  bindingMaterial: {
    readonly envelopeId: string;
    readonly messageType: string;
    readonly profileId: string;
    readonly nonce: string;
    readonly payloadCommitment: string;
    readonly createdAt: string;
  },
  signatureHex: string,
): boolean {
  const spki = Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')]);
  const digest = signatureDigest(JSON.stringify(bindingMaterial));
  return verify(
    null,
    digest,
    createPublicKey({ key: spki, format: 'der', type: 'spki' }),
    Buffer.from(signatureHex, 'hex'),
  );
}

/**
 * A device signature authenticates message origin, not physical service delivery.
 */
export function envelopeBindingFromMessage(envelope: MachineEconomicMessageEnvelope): {
  readonly envelopeId: string;
  readonly messageType: string;
  readonly profileId: string;
  readonly nonce: string;
  readonly payloadCommitment: string;
  readonly createdAt: string;
} {
  return Object.freeze({
    envelopeId: envelope.envelopeId,
    messageType: envelope.messageType,
    profileId: envelope.profileId,
    nonce: envelope.nonce,
    payloadCommitment: envelope.payloadCommitment,
    createdAt: envelope.createdAt,
  });
}