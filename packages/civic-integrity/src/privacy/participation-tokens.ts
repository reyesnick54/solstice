/**
 * Wave 7 verifier credentials as per-epoch blind participation tokens (ADR-0055).
 *
 * A partner issuer that knows who a person is blind-signs one token per person, tier and epoch with
 * RFC 9474 RSA blind signatures (ADR-0054 row 5 fallback, @cloudflare/blindrsa-ts 0.4.6 via
 * @solstice/security/blind-rsa). The issuer sees only a blinded message, so it cannot recognise the
 * token when it is used. SunRey verifies the token against the issuer's published key for that tier and
 * epoch, derives the epoch pseudonym from the token and rejects a second use. Track records continue
 * across epochs through a holder-generated Ed25519 record key whose fingerprint is the recordPseudonym;
 * the issuer never sees it.
 *
 * What each party learns (I3):
 * - issuer: the person, the tier and the epoch they asked a token for, and a blinded message. Nothing
 *   that matches a registration, ballot or reward.
 * - SunRey operator: per registration, the issuer, the tier, the epoch pseudonym and the recordPseudonym
 *   (sealed, P7.4). Never a person, a credential secret or anything the issuer can recompute.
 * - chain observer: nothing from this module.
 * Residual risks (documented, measured in wave7-linkability): a record key is a bearer secret and can be
 * handed to someone else; a person accepted by two issuers holds two tokens per epoch (the per-issuer cap
 * iota bounds the effect); an issuer that times issuance against registrations can narrow candidates, so
 * token issuance closes before registration opens.
 */

import { createPublicKey, verify as nodeVerify } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import {
  blindRsaBlind,
  blindRsaBlindSign,
  blindRsaFinalize,
  blindRsaPrepare,
  blindRsaPreparedPayload,
  blindRsaVerify,
  generateBlindRsaKeyPair,
  importBlindRsaPublicKey,
  type BlindRsaKey,
  type BlindRsaKeyPair,
} from '@solstice/security/blind-rsa';
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type {
  EpochVerifierRegistration,
  VerifierCredentialTier,
  VerifierIssuerRegistry,
} from '../verification/identity.ts';

export const PARTICIPATION_TOKEN_SCHEMA = 'cip.participation_token.v1' as const;
export const VERIFIER_CREDENTIAL_MODE_BLIND_RSA = 'BLIND_RSA_PARTICIPATION_TOKEN' as const;
const TOKEN_NONCE_BYTES = 32;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function tokenMessage(epochId: string, nonce: Uint8Array): Uint8Array {
  if (nonce.length !== TOKEN_NONCE_BYTES) {
    throw new TypeError('token nonce must be 32 bytes');
  }
  return Buffer.concat([encodeString(PARTICIPATION_TOKEN_SCHEMA), encodeString(epochId), Buffer.from(nonce)]);
}

function epochOfTokenMessage(message: Uint8Array): string | null {
  const expect = (buf: Buffer, offset: number): { value: string; next: number } | null => {
    if (offset + 4 > buf.length) return null;
    const len = buf.readUInt32BE(offset);
    if (offset + 4 + len > buf.length) return null;
    return { value: buf.subarray(offset + 4, offset + 4 + len).toString('utf8'), next: offset + 4 + len };
  };
  const buf = Buffer.from(message);
  const schema = expect(buf, 0);
  if (!schema || schema.value !== PARTICIPATION_TOKEN_SCHEMA) return null;
  const epoch = expect(buf, schema.next);
  if (!epoch || buf.length - epoch.next !== TOKEN_NONCE_BYTES) return null;
  return epoch.value;
}

// ── Token keys: one blind RSA key per issuer, tier and epoch ─────────────────────────────────────────

export type ParticipationTokenKeyRecord = Readonly<{
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly epochId: string;
  readonly publicKeySpkiHex: string;
  readonly keyId: string;
}>;

export function participationTokenKeyId(issuerId: string, tier: VerifierCredentialTier, epochId: string, publicKeySpkiHex: string): string {
  return civicRecordDigest('sunrey/civic/participation_token_key/v1', { issuerId, tier, epochId, publicKeySpkiHex });
}

/** Append-only registry of issuer token keys; each change needs two approvers and an active issuer. */
export class ParticipationTokenKeyRegistry {
  private readonly keys = new Map<string, ParticipationTokenKeyRecord>();
  private readonly log: { readonly record: ParticipationTokenKeyRecord; readonly approvers: readonly string[]; readonly eventDigest: string }[] = [];

  private slot(issuerId: string, tier: VerifierCredentialTier, epochId: string): string {
    return `${issuerId}\0${tier}\0${epochId}`;
  }

  register(input: {
    readonly issuerRegistry: VerifierIssuerRegistry;
    readonly issuerId: string;
    readonly tier: VerifierCredentialTier;
    readonly epochId: string;
    readonly publicKeySpkiHex: string;
    readonly approvers: readonly string[];
  }): ParticipationTokenKeyRecord {
    const approvers = [...new Set(input.approvers.filter((a) => a.length > 0))].sort(compareCodeUnits);
    if (approvers.length < 2) {
      throw new Error('participation token keys need two distinct approvers');
    }
    if (!input.issuerRegistry.get(input.issuerId)) {
      throw new Error(`issuer ${input.issuerId} is not registered`);
    }
    const slot = this.slot(input.issuerId, input.tier, input.epochId);
    if (this.keys.has(slot)) {
      throw new Error('a token key is already registered for this issuer, tier and epoch');
    }
    const record = Object.freeze({
      issuerId: input.issuerId,
      tier: input.tier,
      epochId: input.epochId,
      publicKeySpkiHex: input.publicKeySpkiHex,
      keyId: participationTokenKeyId(input.issuerId, input.tier, input.epochId, input.publicKeySpkiHex),
    });
    const prev = this.log.length === 0 ? '0'.repeat(64) : this.log[this.log.length - 1]!.eventDigest;
    const eventDigest = civicRecordDigest('sunrey/civic/participation_token_key_event/v1', { ...record, approvers, prev });
    this.keys.set(slot, record);
    this.log.push(Object.freeze({ record, approvers: Object.freeze(approvers), eventDigest }));
    return record;
  }

  lookup(issuerId: string, tier: VerifierCredentialTier, epochId: string): ParticipationTokenKeyRecord | undefined {
    return this.keys.get(this.slot(issuerId, tier, epochId));
  }
}

// ── Simulated partner issuer (runs outside SunRey; holds identities and private keys) ─────────────────

export type BlindTokenIssuanceTranscriptRow = Readonly<{
  readonly personRef: string;
  readonly tier: VerifierCredentialTier;
  readonly epochId: string;
  readonly blindedMsgHex: string;
  readonly blindSignatureHex: string;
}>;

/**
 * A partner issuer simulation. It runs its own personhood check (outside SunRey), keeps its private
 * keys, refuses a second token per person and epoch, and refuses revoked people. Its transcript is
 * what the issuer could ever show anyone; linkability tests use it as the issuer's full view.
 */
export class SimulatedPartnerIssuer {
  readonly issuerId: string;
  private readonly keys = new Map<string, BlindRsaKeyPair>();
  private readonly issued = new Set<string>();
  private readonly revoked = new Set<string>();
  private readonly tierOf = new Map<string, VerifierCredentialTier>();
  readonly transcript: BlindTokenIssuanceTranscriptRow[] = [];

  constructor(issuerId: string) {
    this.issuerId = issuerId;
  }

  /** The issuer's own enrolment result (outside SunRey): which tier of personhood check a person passed. */
  enrol(personRef: string, tier: VerifierCredentialTier): void {
    this.tierOf.set(personRef, tier);
  }

  /** Revocation: the issuer stops issuing; the person's last token lapses with its epoch. */
  revoke(personRef: string): void {
    this.revoked.add(personRef);
  }

  async keyFor(tier: VerifierCredentialTier, epochId: string): Promise<BlindRsaKeyPair> {
    const slot = `${tier}\0${epochId}`;
    let key = this.keys.get(slot);
    if (!key) {
      key = await generateBlindRsaKeyPair();
      this.keys.set(slot, key);
    }
    return key;
  }

  async issue(input: {
    readonly personRef: string;
    readonly epochId: string;
    readonly blindedMsg: Uint8Array;
  }): Promise<Readonly<{ ok: true; tier: VerifierCredentialTier; blindSignature: Uint8Array }> | Readonly<{ ok: false; code: 'NOT_ENROLLED' | 'REVOKED' | 'ALREADY_ISSUED_THIS_EPOCH' }>> {
    const tier = this.tierOf.get(input.personRef);
    if (!tier) return { ok: false, code: 'NOT_ENROLLED' };
    if (this.revoked.has(input.personRef)) return { ok: false, code: 'REVOKED' };
    const once = `${input.personRef}\0${input.epochId}`;
    if (this.issued.has(once)) return { ok: false, code: 'ALREADY_ISSUED_THIS_EPOCH' };
    const key = await this.keyFor(tier, input.epochId);
    const blindSignature = await blindRsaBlindSign(key.privateKey, input.blindedMsg);
    this.issued.add(once);
    this.transcript.push(
      Object.freeze({
        personRef: input.personRef,
        tier,
        epochId: input.epochId,
        blindedMsgHex: Buffer.from(input.blindedMsg).toString('hex'),
        blindSignatureHex: Buffer.from(blindSignature).toString('hex'),
      }),
    );
    return { ok: true, tier, blindSignature };
  }
}

// ── Holder (client side) ─────────────────────────────────────────────────────────────────────────────

export type ParticipationTokenV1 = Readonly<{
  readonly schemaVersion: typeof PARTICIPATION_TOKEN_SCHEMA;
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly epochId: string;
  /** RFC 9474 prepared message: 32-byte random prefix ‖ token message. */
  readonly preparedHex: string;
  readonly signatureHex: string;
}>;

export type PendingTokenRequest = Readonly<{
  readonly epochId: string;
  readonly prepared: Uint8Array;
  readonly inv: Uint8Array;
  readonly blindedMsg: Uint8Array;
}>;

/** Client: build a blinded token request. The nonce never leaves the client in the clear. */
export async function requestParticipationToken(input: {
  readonly issuerPublicKey: BlindRsaKey;
  readonly epochId: string;
  readonly nonce: Uint8Array;
}): Promise<PendingTokenRequest> {
  const prepared = blindRsaPrepare(tokenMessage(input.epochId, input.nonce));
  const { blindedMsg, inv } = await blindRsaBlind(input.issuerPublicKey, prepared);
  return Object.freeze({ epochId: input.epochId, prepared, inv, blindedMsg });
}

/** Client: unblind the issuer's answer into a token. */
export async function finalizeParticipationToken(input: {
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly issuerPublicKey: BlindRsaKey;
  readonly pending: PendingTokenRequest;
  readonly blindSignature: Uint8Array;
}): Promise<ParticipationTokenV1> {
  const signature = await blindRsaFinalize(input.issuerPublicKey, input.pending.prepared, input.blindSignature, input.pending.inv);
  return Object.freeze({
    schemaVersion: PARTICIPATION_TOKEN_SCHEMA,
    issuerId: input.issuerId,
    tier: input.tier,
    epochId: input.pending.epochId,
    preparedHex: Buffer.from(input.pending.prepared).toString('hex'),
    signatureHex: Buffer.from(signature).toString('hex'),
  });
}

/** Epoch pseudonym: a digest of the token itself, so it is unique per token and unknown to the issuer. */
export function participationEpochPseudonym(token: ParticipationTokenV1): string {
  return civicDomainDigest('sunrey/civic/participation_epoch_pseudonym/v1', Buffer.from(token.preparedHex, 'hex'));
}

/** recordPseudonym: fingerprint of the holder's Ed25519 record public key (32 raw bytes, hex). */
export function recordPseudonymFromRecordKey(recordPublicKeyHex: string): string {
  if (!/^[0-9a-f]{64}$/u.test(recordPublicKeyHex)) {
    throw new TypeError('record public key must be 32 raw Ed25519 bytes in hex');
  }
  return civicDomainDigest('sunrey/civic/record_key/v1', Buffer.from(recordPublicKeyHex, 'hex'));
}

/** The message the record key signs at registration: binds the record to this token and epoch. */
export function recordBindingMessage(epochId: string, epochPseudonym: string): Buffer {
  return Buffer.from(civicRecordDigest('sunrey/civic/record_key_binding/v1', { epochId, epochPseudonym }), 'hex');
}

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function verifyRecordSignature(recordPublicKeyHex: string, message: Buffer, signatureHex: string): boolean {
  if (!/^[0-9a-f]{128}$/u.test(signatureHex)) return false;
  try {
    const key = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(recordPublicKeyHex, 'hex')]), format: 'der', type: 'spki' });
    return nodeVerify(null, message, key, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}

// ── Registration (SunRey side) ───────────────────────────────────────────────────────────────────────

export type ParticipationRegistrationRefusal =
  | 'ISSUER_NOT_REGISTERED'
  | 'ISSUER_EMERGENCY_REVOKED'
  | 'TOKEN_KEY_NOT_REGISTERED'
  | 'TOKEN_EPOCH_MISMATCH'
  | 'TOKEN_SIGNATURE_INVALID'
  | 'TOKEN_ALREADY_USED'
  | 'RECORD_SIGNATURE_INVALID'
  | 'RECORD_ALREADY_REGISTERED_THIS_EPOCH';

export type ParticipationRegistrationResult =
  | { readonly ok: true; readonly registration: EpochVerifierRegistration }
  | { readonly ok: false; readonly code: ParticipationRegistrationRefusal };

/** Two-approver emergency removal of an issuer, effective from an epoch (P7.7). */
export type IssuerEmergencyRevocation = Readonly<{
  readonly issuerId: string;
  readonly effectiveFromEpochId: string;
  readonly approvers: readonly string[];
  readonly eventDigest: string;
}>;

export function recordIssuerEmergencyRevocation(input: {
  readonly issuerId: string;
  readonly effectiveFromEpochId: string;
  readonly approvers: readonly string[];
}): IssuerEmergencyRevocation {
  const approvers = [...new Set(input.approvers.filter((a) => a.length > 0))].sort(compareCodeUnits);
  if (approvers.length < 2) {
    throw new Error('issuer emergency revocation requires two approvers');
  }
  return Object.freeze({
    issuerId: input.issuerId,
    effectiveFromEpochId: input.effectiveFromEpochId,
    approvers: Object.freeze(approvers),
    eventDigest: civicRecordDigest('sunrey/civic/issuer_emergency_revocation/v1', {
      issuerId: input.issuerId,
      effectiveFromEpochId: input.effectiveFromEpochId,
      approvers,
    }),
  });
}

/**
 * Epoch registry for blind participation tokens. It holds no person, no credential secret and nothing an
 * issuer can recompute: the stored credentialDigest is the token key id, shared by every holder of that
 * issuer, tier and epoch.
 */
export class ParticipationEpochRegistry {
  private readonly log: EpochVerifierRegistration[] = [];
  private readonly usedTokens = new Set<string>();
  private readonly recordsThisEpoch = new Set<string>();
  private readonly emergency: IssuerEmergencyRevocation[] = [];

  private readonly issuerRegistry: VerifierIssuerRegistry;
  private readonly tokenKeys: ParticipationTokenKeyRegistry;
  /** Epoch ordering for emergency revocations (canonical epoch ids compare as code units). */
  private readonly epochAtOrAfter: (epochId: string, boundary: string) => boolean;

  constructor(
    issuerRegistry: VerifierIssuerRegistry,
    tokenKeys: ParticipationTokenKeyRegistry,
    epochAtOrAfter: (epochId: string, boundary: string) => boolean = (e, b) => e >= b,
  ) {
    this.issuerRegistry = issuerRegistry;
    this.tokenKeys = tokenKeys;
    this.epochAtOrAfter = epochAtOrAfter;
  }

  applyEmergencyRevocation(event: IssuerEmergencyRevocation): void {
    this.emergency.push(event);
  }

  async register(input: {
    readonly epochId: string;
    readonly token: ParticipationTokenV1;
    readonly recordPublicKeyHex: string;
    readonly recordSignatureHex: string;
    readonly subjectConflictIds: readonly string[];
    readonly languages: readonly string[];
    readonly registeredAtUtc: UtcInstant;
  }): Promise<ParticipationRegistrationResult> {
    const refuse = (code: ParticipationRegistrationRefusal): ParticipationRegistrationResult => ({ ok: false, code });
    const { token } = input;
    if (!this.issuerRegistry.get(token.issuerId)) return refuse('ISSUER_NOT_REGISTERED');
    if (this.emergency.some((r) => r.issuerId === token.issuerId && this.epochAtOrAfter(input.epochId, r.effectiveFromEpochId))) {
      return refuse('ISSUER_EMERGENCY_REVOKED');
    }
    if (token.epochId !== input.epochId) return refuse('TOKEN_EPOCH_MISMATCH');
    const key = this.tokenKeys.lookup(token.issuerId, token.tier, input.epochId);
    if (!key) return refuse('TOKEN_KEY_NOT_REGISTERED');
    const prepared = Buffer.from(token.preparedHex, 'hex');
    let embeddedEpoch: string | null = null;
    try {
      embeddedEpoch = epochOfTokenMessage(blindRsaPreparedPayload(prepared));
    } catch {
      embeddedEpoch = null;
    }
    if (embeddedEpoch !== input.epochId) return refuse('TOKEN_EPOCH_MISMATCH');
    const publicKey = await importBlindRsaPublicKey(key.publicKeySpkiHex);
    if (!(await blindRsaVerify(publicKey, Buffer.from(token.signatureHex, 'hex'), prepared))) {
      return refuse('TOKEN_SIGNATURE_INVALID');
    }
    const epochPseudonym = participationEpochPseudonym(token);
    const usedKey = `${input.epochId}\0${epochPseudonym}`;
    if (this.usedTokens.has(usedKey)) return refuse('TOKEN_ALREADY_USED');
    let recordPseudonym: string;
    try {
      recordPseudonym = recordPseudonymFromRecordKey(input.recordPublicKeyHex);
    } catch {
      return refuse('RECORD_SIGNATURE_INVALID');
    }
    if (!verifyRecordSignature(input.recordPublicKeyHex, recordBindingMessage(input.epochId, epochPseudonym), input.recordSignatureHex)) {
      return refuse('RECORD_SIGNATURE_INVALID');
    }
    const recordKey = `${input.epochId}\0${recordPseudonym}`;
    if (this.recordsThisEpoch.has(recordKey)) return refuse('RECORD_ALREADY_REGISTERED_THIS_EPOCH');

    this.usedTokens.add(usedKey);
    this.recordsThisEpoch.add(recordKey);
    const at = requireCanonicalCegUtcInstant(input.registeredAtUtc);
    const subjectConflictIds = [...new Set(input.subjectConflictIds)].sort(compareCodeUnits);
    const languages = [...new Set(input.languages.filter((l) => l.length > 0))].sort(compareCodeUnits);
    const sequence = this.log.length;
    const prev = sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.registrationDigest;
    const body = {
      sequence,
      epochId: input.epochId,
      epochPseudonym,
      recordPseudonym,
      issuerId: token.issuerId,
      tier: token.tier,
      credentialDigest: key.keyId,
      subjectConflictIds,
      languages,
      registeredAtUtc: at,
    };
    const registration: EpochVerifierRegistration = Object.freeze({
      ...body,
      subjectConflictIds: Object.freeze(subjectConflictIds),
      languages: Object.freeze(languages),
      registrationDigest: civicRecordDigest('sunrey/civic/epoch_verifier_registration/v1', { ...body, prev }),
    });
    this.log.push(registration);
    return { ok: true, registration };
  }

  entries(): readonly EpochVerifierRegistration[] {
    return Object.freeze([...this.log]);
  }
}
