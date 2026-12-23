import { createPrivateKey, randomBytes, sign } from 'node:crypto';

import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1, createEd25519SignatureProvider, secureRandomHex } from '@solstice/security';

const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

import {
  ParticipationEpochRegistry,
  ParticipationTokenKeyRegistry,
  SimulatedPartnerIssuer,
  finalizeParticipationToken,
  participationEpochPseudonym,
  recordBindingMessage,
  requestParticipationToken,
  type ParticipationTokenV1,
} from '../src/privacy/participation-tokens.ts';
import { importBlindRsaPublicKey } from '@solstice/security/blind-rsa';
import { VerifierIssuerRegistry, issuerPublicKeyFromSeed } from '../src/verification/identity.ts';

export const NOW = asUtcInstant('2026-07-20T00:00:00.000Z');

export type RecordKey = Readonly<{ publicKeyHex: string; sign(message: Buffer): string }>;

export function newRecordKey(): RecordKey {
  const provider = createEd25519SignatureProvider();
  const generated = provider.generateKey('TRANSACTION_SIGNING', SUITE_SUNREY_ED25519_V1, secureRandomHex(16));
  if (!generated.ok) {
    throw new Error(generated.error.message);
  }
  const { publicKey, privateKey } = generated.value;
  const privateKeyObj = createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, privateKey.reveal()]),
    format: 'der',
    type: 'pkcs8',
  });
  return Object.freeze({
    publicKeyHex: publicKey.publicKeyHex,
    sign: (message: Buffer) => sign(null, message, privateKeyObj).toString('hex'),
  });
}

export function issuerRegistryWith(...issuerIds: string[]): VerifierIssuerRegistry {
  const registry = new VerifierIssuerRegistry();
  for (const issuerId of issuerIds) {
    registry.apply({
      op: 'ADD',
      issuer: { issuerId, suiteId: SUITE_SUNREY_ED25519_V1, publicKeyHex: issuerPublicKeyFromSeed('0c'.repeat(32), issuerId) },
      approvers: ['approver.a', 'approver.b'],
    });
  }
  return registry;
}

/** Publish an issuer's token key for a tier and epoch in SunRey's key registry. */
export async function publishTokenKey(
  issuer: SimulatedPartnerIssuer,
  tokenKeys: ParticipationTokenKeyRegistry,
  issuers: VerifierIssuerRegistry,
  tier: 'BASIC' | 'ESTABLISHED',
  epochId: string,
): Promise<void> {
  const key = await issuer.keyFor(tier, epochId);
  tokenKeys.register({ issuerRegistry: issuers, issuerId: issuer.issuerId, tier, epochId, publicKeySpkiHex: key.publicKeySpkiHex, approvers: ['approver.a', 'approver.b'] });
}

/** Full client flow: blind request, issuer signs, client unblinds. */
export async function obtainToken(
  issuer: SimulatedPartnerIssuer,
  tokenKeys: ParticipationTokenKeyRegistry,
  personRef: string,
  tier: 'BASIC' | 'ESTABLISHED',
  epochId: string,
): Promise<ParticipationTokenV1 | string> {
  const record = tokenKeys.lookup(issuer.issuerId, tier, epochId)!;
  const publicKey = await importBlindRsaPublicKey(record.publicKeySpkiHex);
  const pending = await requestParticipationToken({ issuerPublicKey: publicKey, epochId, nonce: randomBytes(32) });
  const answer = await issuer.issue({ personRef, epochId, blindedMsg: pending.blindedMsg });
  if (!answer.ok) return answer.code;
  return finalizeParticipationToken({ issuerId: issuer.issuerId, tier: answer.tier, issuerPublicKey: publicKey, pending, blindSignature: answer.blindSignature });
}

export async function registerToken(
  registry: ParticipationEpochRegistry,
  epochId: string,
  token: ParticipationTokenV1,
  recordKey: RecordKey,
) {
  const psi = participationEpochPseudonym(token);
  return registry.register({
    epochId,
    token,
    recordPublicKeyHex: recordKey.publicKeyHex,
    recordSignatureHex: recordKey.sign(recordBindingMessage(epochId, psi)),
    subjectConflictIds: [],
    languages: ['en'],
    registeredAtUtc: NOW,
  });
}

export { ParticipationEpochRegistry, ParticipationTokenKeyRegistry, SimulatedPartnerIssuer };
