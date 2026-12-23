/**
 * Verifier pseudonyms, simulated credentials, issuer registry, and epoch registration.
 * Wave 6 PoBV identity layer — I3: no stored link between natural persons and ballots/rewards.
 */

import { createHash } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import {
  createDefaultCryptoSuiteRegistry,
  createSecurityProviderCatalog,
  SUITE_SUNREY_ED25519_V1,
} from '@solstice/security';
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import {
  BBS_VERIFIER_CREDENTIAL_SUITE_ID,
  VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND,
  type VerifierCredentialIssuerModeBbs,
} from './bbs-credentials.ts';
import {
  verifyBbsEpochRegistrationPresentation,
  type BbsEpochRegistrationPresentationV1,
} from './bbs-registration.ts';
import { SealedTrackRecordStore } from './sealed-track-record-store.ts';

export const VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE = 'SIMULATION_ISSUER_LINKABLE' as const;
export type VerifierCredentialIssuerMode = typeof VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE;

export type CivicCredentialIssuerMode =
  | VerifierCredentialIssuerMode
  | VerifierCredentialIssuerModeBbs;

export type VerifierCredentialTier = 'BASIC' | 'ESTABLISHED';

export type VerifierCredentialBodyV1 = Readonly<{
  readonly schemaVersion: 'cip.verifier_credential.v1';
  readonly pseudonym: string;
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
}>;

export type VerifierCredentialV1 = VerifierCredentialBodyV1 &
  Readonly<{
    readonly suiteId: string;
    readonly signatureHex: string;
    readonly credentialDigest: string;
  }>;

export type VerifierIssuerRecord = Readonly<{
  readonly issuerId: string;
  readonly suiteId: string;
  readonly publicKeyHex: string;
}>;

export type VerifierIssuerRegistryEvent = Readonly<{
  readonly sequence: number;
  readonly op: 'ADD' | 'REMOVE';
  readonly issuer: VerifierIssuerRecord;
  readonly approvers: readonly string[];
  readonly eventDigest: string;
}>;

export type EpochVerifierRegistration = Readonly<{
  readonly sequence: number;
  readonly epochId: string;
  readonly epochPseudonym: string;
  readonly credentialIssuerMode: CivicCredentialIssuerMode;
  /**
   * Wave 6 simulation only (`SIMULATION_ISSUER_LINKABLE`). BBS epochs seal the track-record
   * pseudonym in {@link SealedTrackRecordStore}; it never appears in anchored registration digests.
   */
  readonly recordPseudonym?: string;
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly credentialDigest: string;
  readonly subjectConflictIds: readonly string[];
  readonly languages: readonly string[];
  readonly registeredAtUtc: UtcInstant;
  readonly registrationDigest: string;
}>;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function encodeStringChain(parts: readonly string[]): Buffer {
  return Buffer.concat(parts.map((part) => encodeString(part)));
}

/** Track-record key derived from the stable verifier pseudonym (see EpochVerifierRegistration). */
export function recordPseudonym(pseudonym: string): string {
  return civicDomainDigest('sunrey/civic/record_pseudonym/v1', encodeString(pseudonym));
}

/** Client-side stable pseudonym from a 32-byte secret (server must never receive the secret). */
export function verifierPseudonymFromSecret(secret: Uint8Array): string {
  if (secret.length !== 32) {
    throw new TypeError('verifier secret must be exactly 32 bytes');
  }
  return civicDomainDigest('sunrey/civic/verifier_pseudonym/v1', secret);
}

/** Per-epoch voter id derived from stable pseudonym. */
export function epochPseudonym(pseudonym: string, epochId: string): string {
  if (pseudonym.length === 0 || epochId.length === 0) {
    throw new TypeError('pseudonym and epochId are required');
  }
  const payload = encodeStringChain([pseudonym, epochId]);
  return civicDomainDigest('sunrey/civic/epoch_pseudonym/v1', payload);
}

/** One ballot per nullifier within an epoch. */
export function claimNullifier(epochPseudonymValue: string, claimId: string, epochId: string): string {
  if (epochPseudonymValue.length === 0 || claimId.length === 0 || epochId.length === 0) {
    throw new TypeError('epochPseudonym, claimId, and epochId are required');
  }
  const payload = encodeStringChain([epochPseudonymValue, claimId, epochId]);
  return civicDomainDigest('sunrey/civic/nullifier/v1', payload);
}

function signatureProvider() {
  const suite = createDefaultCryptoSuiteRegistry().get(SUITE_SUNREY_ED25519_V1);
  if (!suite.ok || !suite.value.signatureAlgorithm) {
    throw new TypeError(`CryptoSuite ${SUITE_SUNREY_ED25519_V1} unavailable`);
  }
  const provider = createSecurityProviderCatalog().signature(suite.value.signatureAlgorithm);
  if (!provider.ok) {
    throw new TypeError(provider.error.message);
  }
  return { suiteId: suite.value.suiteId as string, provider: provider.value };
}

function credentialMessage(body: VerifierCredentialBodyV1): Buffer {
  return Buffer.from(
    civicRecordDigest('sunrey/civic/verifier_credential/v1', {
      schemaVersion: body.schemaVersion,
      pseudonym: body.pseudonym,
      issuerId: body.issuerId,
      tier: body.tier,
      validFromUtc: body.validFromUtc,
      validUntilUtc: body.validUntilUtc,
    }),
    'hex',
  );
}

export function issuerPublicKeyFromSeed(seedHex: string, issuerId: string): string {
  const { provider, suiteId } = signatureProvider();
  const derived = provider.fromSeed(seedHex, 'TRANSACTION_SIGNING', suiteId as never, issuerId);
  if (!derived.ok) {
    throw new TypeError(derived.error.message);
  }
  return derived.value.publicKey.publicKeyHex;
}

/** Governed append-only issuer registry (two distinct approvers per change). */
export class VerifierIssuerRegistry {
  private readonly log: VerifierIssuerRegistryEvent[] = [];
  private readonly active = new Map<string, VerifierIssuerRecord>();

  apply(input: {
    readonly op: 'ADD' | 'REMOVE';
    readonly issuer: VerifierIssuerRecord;
    readonly approvers: readonly string[];
  }): VerifierIssuerRegistryEvent {
    const approvers = [...new Set(input.approvers.filter((id) => id.length > 0))].sort(compareCodeUnits);
    if (approvers.length < 2) {
      throw new Error('verifier issuer registry changes need two distinct approvers');
    }
    if (input.op === 'ADD') {
      if (this.active.has(input.issuer.issuerId)) {
        throw new Error(`verifier issuer ${input.issuer.issuerId} already registered`);
      }
      const ed25519Ok =
        input.issuer.suiteId === SUITE_SUNREY_ED25519_V1 && /^[0-9a-f]{64}$/u.test(input.issuer.publicKeyHex);
      const bbsOk =
        input.issuer.suiteId === BBS_VERIFIER_CREDENTIAL_SUITE_ID &&
        /^[0-9a-f]{96,256}$/u.test(input.issuer.publicKeyHex);
      if (!ed25519Ok && !bbsOk) {
        throw new Error('verifier issuer needs a sunrey-ed25519-v1 or BBS public key');
      }
    } else if (!this.active.has(input.issuer.issuerId)) {
      throw new Error(`verifier issuer ${input.issuer.issuerId} is not registered`);
    }
    const sequence = this.log.length;
    const eventDigest = civicRecordDigest('sunrey/civic/verifier_issuer_registry_event/v1', {
      sequence,
      op: input.op,
      issuer: { ...input.issuer },
      approvers,
      prev: sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.eventDigest,
    });
    const event = Object.freeze({
      sequence,
      op: input.op,
      issuer: Object.freeze({ ...input.issuer }),
      approvers: Object.freeze(approvers),
      eventDigest,
    });
    this.log.push(event);
    if (input.op === 'ADD') {
      this.active.set(input.issuer.issuerId, event.issuer);
    } else {
      this.active.delete(input.issuer.issuerId);
    }
    return event;
  }

  get(issuerId: string): VerifierIssuerRecord | undefined {
    return this.active.get(issuerId);
  }

  events(): readonly VerifierIssuerRegistryEvent[] {
    return Object.freeze([...this.log]);
  }

  replayDigest(): string {
    const tail = this.log.length === 0 ? '0'.repeat(64) : this.log[this.log.length - 1]!.eventDigest;
    return civicRecordDigest('sunrey/civic/verifier_issuer_registry_event/v1', {
      kind: 'REPLAY_HEAD',
      eventCount: this.log.length,
      tailDigest: tail,
    });
  }
}

export type VerifierCredentialPort = Readonly<{
  readonly issuerMode: VerifierCredentialIssuerMode;
  issueCredential(input: {
    readonly pseudonym: string;
    readonly issuerId: string;
    readonly tier: VerifierCredentialTier;
    readonly validFromUtc: UtcInstant;
    readonly validUntilUtc: UtcInstant;
    readonly issuerSeedHex: string;
  }): VerifierCredentialV1;
  verifyCredential(credential: VerifierCredentialV1, registry: VerifierIssuerRegistry, atUtc: UtcInstant): boolean;
}>;

/** Simulated partner issuer: sees the pseudonym it signs (replaced by BBS+ in Wave 7). */
export function createSimulationVerifierCredentialPort(): VerifierCredentialPort {
  return Object.freeze({
    issuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
    issueCredential(input) {
      const body: VerifierCredentialBodyV1 = Object.freeze({
        schemaVersion: 'cip.verifier_credential.v1',
        pseudonym: input.pseudonym,
        issuerId: input.issuerId,
        tier: input.tier,
        validFromUtc: requireCanonicalCegUtcInstant(input.validFromUtc),
        validUntilUtc: requireCanonicalCegUtcInstant(input.validUntilUtc),
      });
      const issuer = {
        issuerId: input.issuerId,
        suiteId: SUITE_SUNREY_ED25519_V1,
        publicKeyHex: issuerPublicKeyFromSeed(input.issuerSeedHex, input.issuerId),
      };
      const { provider, suiteId } = signatureProvider();
      const message = credentialMessage(body);
      const signed = provider.signRaw(input.issuerSeedHex, issuer.publicKeyHex, message);
      if (!signed.ok) {
        throw new TypeError(signed.error.message);
      }
      return Object.freeze({
        ...body,
        suiteId,
        signatureHex: signed.value.toString('hex'),
        credentialDigest: message.toString('hex'),
      });
    },
    verifyCredential(credential, registry, atUtc) {
      const issuer = registry.get(credential.issuerId);
      if (!issuer || credential.suiteId !== issuer.suiteId) {
        return false;
      }
      const at = requireCanonicalCegUtcInstant(atUtc);
      const from = requireCanonicalCegUtcInstant(credential.validFromUtc);
      const until = requireCanonicalCegUtcInstant(credential.validUntilUtc);
      if (at < from || at > until) {
        return false;
      }
      const message = credentialMessage(credential);
      if (message.toString('hex') !== credential.credentialDigest) {
        return false;
      }
      const { provider } = signatureProvider();
      return provider.verifyRaw(issuer.publicKeyHex, message, credential.signatureHex).ok;
    },
  });
}

export type EpochRegistrationRefusal =
  | 'CREDENTIAL_EXPIRED'
  | 'ISSUER_NOT_REGISTERED'
  | 'CREDENTIAL_SIGNATURE_INVALID'
  | 'EPOCH_PSEUDONYM_MISMATCH'
  | 'DUPLICATE_EPOCH_PSEUDONYM'
  | 'BBS_ISSUER_SUITE_MISMATCH'
  | 'BBS_PRESENTATION_INVALID';

export type EpochRegistrationResult =
  | { readonly ok: true; readonly registration: EpochVerifierRegistration }
  | { readonly ok: false; readonly code: EpochRegistrationRefusal };

/** Append-only per-epoch verifier registry (root is a leaf of the epoch record in P6.8). */
export class EpochVerifierRegistry {
  private readonly log: EpochVerifierRegistration[] = [];
  private readonly byEpochPseudonym = new Map<string, EpochVerifierRegistration>();
  private readonly credentialPort: VerifierCredentialPort;
  private readonly issuerRegistry: VerifierIssuerRegistry;
  private readonly sealedTrackRecords: SealedTrackRecordStore;

  constructor(
    credentialPort: VerifierCredentialPort,
    issuerRegistry: VerifierIssuerRegistry,
    sealedTrackRecords: SealedTrackRecordStore = new SealedTrackRecordStore(),
  ) {
    this.credentialPort = credentialPort;
    this.issuerRegistry = issuerRegistry;
    this.sealedTrackRecords = sealedTrackRecords;
  }

  sealedTrackRecordStore(): SealedTrackRecordStore {
    return this.sealedTrackRecords;
  }

  register(input: {
    readonly epochId: string;
    readonly credential: VerifierCredentialV1;
    readonly epochPseudonym: string;
    readonly subjectConflictIds: readonly string[];
    readonly languages: readonly string[];
    readonly registeredAtUtc: UtcInstant;
  }): EpochRegistrationResult {
    const at = requireCanonicalCegUtcInstant(input.registeredAtUtc);
    if (!this.credentialPort.verifyCredential(input.credential, this.issuerRegistry, at)) {
      if (!this.issuerRegistry.get(input.credential.issuerId)) {
        return { ok: false, code: 'ISSUER_NOT_REGISTERED' };
      }
      const from = requireCanonicalCegUtcInstant(input.credential.validFromUtc);
      const until = requireCanonicalCegUtcInstant(input.credential.validUntilUtc);
      if (at < from || at > until) {
        return { ok: false, code: 'CREDENTIAL_EXPIRED' };
      }
      return { ok: false, code: 'CREDENTIAL_SIGNATURE_INVALID' };
    }
    const expectedPsi = epochPseudonym(input.credential.pseudonym, input.epochId);
    if (expectedPsi !== input.epochPseudonym) {
      return { ok: false, code: 'EPOCH_PSEUDONYM_MISMATCH' };
    }
    if (this.byEpochPseudonym.has(input.epochPseudonym)) {
      return { ok: false, code: 'DUPLICATE_EPOCH_PSEUDONYM' };
    }
    const subjectConflictIds = [...new Set(input.subjectConflictIds)].sort(compareCodeUnits);
    const languages = [...new Set(input.languages.filter((l) => l.length > 0))].sort(compareCodeUnits);
    const sequence = this.log.length;
    const prev = sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.registrationDigest;
    const recordPseudonymValue = recordPseudonym(input.credential.pseudonym);
    const registrationDigest = civicRecordDigest('sunrey/civic/epoch_verifier_registration/v1', {
      sequence,
      epochId: input.epochId,
      epochPseudonym: input.epochPseudonym,
      recordPseudonym: recordPseudonymValue,
      issuerId: input.credential.issuerId,
      tier: input.credential.tier,
      credentialDigest: input.credential.credentialDigest,
      subjectConflictIds,
      languages,
      registeredAtUtc: at,
      prev,
    });
    const registration = Object.freeze({
      sequence,
      epochId: input.epochId,
      epochPseudonym: input.epochPseudonym,
      credentialIssuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
      recordPseudonym: recordPseudonymValue,
      issuerId: input.credential.issuerId,
      tier: input.credential.tier,
      credentialDigest: input.credential.credentialDigest,
      subjectConflictIds: Object.freeze(subjectConflictIds),
      languages: Object.freeze(languages),
      registeredAtUtc: at,
      registrationDigest,
    });
    this.log.push(registration);
    this.byEpochPseudonym.set(input.epochPseudonym, registration);
    return { ok: true, registration };
  }

  async registerBbs(input: {
    readonly epochId: string;
    readonly presentation: BbsEpochRegistrationPresentationV1;
    readonly subjectConflictIds: readonly string[];
    readonly languages: readonly string[];
    readonly registeredAtUtc: UtcInstant;
  }): Promise<EpochRegistrationResult> {
    requireCanonicalCegUtcInstant(input.registeredAtUtc);
    const issuer = this.issuerRegistry.get(input.presentation.credential.issuerId);
    if (!issuer || issuer.suiteId !== BBS_VERIFIER_CREDENTIAL_SUITE_ID) {
      return { ok: false, code: 'ISSUER_NOT_REGISTERED' };
    }
    if (issuer.publicKeyHex.length === 0) {
      return { ok: false, code: 'BBS_ISSUER_SUITE_MISMATCH' };
    }
    const verified = await verifyBbsEpochRegistrationPresentation({
      presentation: input.presentation,
      epochId: input.epochId,
      issuer,
    });
    if (!verified.ok) {
      return { ok: false, code: 'BBS_PRESENTATION_INVALID' };
    }
    if (this.byEpochPseudonym.has(input.presentation.epochPseudonym)) {
      return { ok: false, code: 'DUPLICATE_EPOCH_PSEUDONYM' };
    }
    const subjectConflictIds = [...new Set(input.subjectConflictIds)].sort(compareCodeUnits);
    const languages = [...new Set(input.languages.filter((l) => l.length > 0))].sort(compareCodeUnits);
    const sequence = this.log.length;
    const prev = sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.registrationDigest;
    const at = requireCanonicalCegUtcInstant(input.registeredAtUtc);
    const registrationDigest = civicRecordDigest('sunrey/civic/epoch_verifier_registration/v1', {
      sequence,
      epochId: input.epochId,
      epochPseudonym: input.presentation.epochPseudonym,
      credentialIssuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND,
      issuerId: input.presentation.credential.issuerId,
      tier: input.presentation.credential.tier,
      credentialDigest: input.presentation.credential.credentialDigest,
      subjectConflictIds,
      languages,
      registeredAtUtc: at,
      prev,
    });
    const registration = Object.freeze({
      sequence,
      epochId: input.epochId,
      epochPseudonym: input.presentation.epochPseudonym,
      credentialIssuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND,
      issuerId: input.presentation.credential.issuerId,
      tier: input.presentation.credential.tier,
      credentialDigest: input.presentation.credential.credentialDigest,
      subjectConflictIds: Object.freeze(subjectConflictIds),
      languages: Object.freeze(languages),
      registeredAtUtc: at,
      registrationDigest,
    });
    this.log.push(registration);
    this.byEpochPseudonym.set(input.presentation.epochPseudonym, registration);
    this.sealedTrackRecords.seal(input.presentation.epochPseudonym, input.presentation.recordPseudonym);
    return { ok: true, registration };
  }

  entries(): readonly EpochVerifierRegistration[] {
    return Object.freeze([...this.log]);
  }

  get(epochPseudonymValue: string): EpochVerifierRegistration | undefined {
    return this.byEpochPseudonym.get(epochPseudonymValue);
  }

  /** Track-record key for a registered psi_e (used only by track-record and settlement code). */
  recordPseudonymOf(epochPseudonymValue: string): string | undefined {
    const entry = this.byEpochPseudonym.get(epochPseudonymValue);
    if (!entry) {
      return undefined;
    }
    if (entry.recordPseudonym !== undefined) {
      return entry.recordPseudonym;
    }
    return this.sealedTrackRecords.lookup(epochPseudonymValue);
  }

  /** Merkle-ready epoch registry root digest (no identity fields). */
  rootDigest(): string {
    const tail = this.log.length === 0 ? '0'.repeat(64) : this.log[this.log.length - 1]!.registrationDigest;
    return civicRecordDigest('sunrey/civic/epoch_verifier_registration/v1', {
      kind: 'REGISTRY_ROOT',
      entryCount: this.log.length,
      tailDigest: tail,
    });
  }

  replayDigest(): string {
    return this.rootDigest();
  }
}

export const DEFAULT_VERIFIER_CREDENTIAL_PORT = createSimulationVerifierCredentialPort();

/** Deterministic 32-byte secret for Wave 6 fixtures (not for production clients). */
export function fixtureSecret(label: string): Uint8Array {
  return createHash('sha256').update(`sunrey/civic/fixture-secret/v1\0${label}`, 'utf8').digest();
}