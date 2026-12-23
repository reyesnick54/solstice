/**
 * Verifier pseudonyms, epoch pseudonyms, and nullifiers (I3 — no stored identity linkage).
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { compareCodeUnits } from './fixed.ts';
import type { VerifierTier } from './params.ts';

export type VerifierPseudonym = string & { readonly __brand: 'VerifierPseudonym' };
export type EpochPseudonym = string & { readonly __brand: 'EpochPseudonym' };
export type CivicNullifier = string & { readonly __brand: 'CivicNullifier' };

function digestDomain(
  domain:
    | 'sunrey/civic/verifier_pseudonym/v1'
    | 'sunrey/civic/epoch_pseudonym/v1'
    | 'sunrey/civic/nullifier/v1',
  parts: readonly (string | Buffer)[],
): string {
  const payload = Buffer.concat(parts.map((part) => (typeof part === 'string' ? encodeString(part) : part)));
  return civicDomainDigest(domain, payload);
}

/** Client-side only: 32-byte verifier secret → stable pseudonym (never stored server-side). */
export function deriveVerifierPseudonym(secret: Uint8Array): VerifierPseudonym {
  if (secret.length !== 32) {
    throw new TypeError('verifier secret must be 32 bytes');
  }
  return digestDomain('sunrey/civic/verifier_pseudonym/v1', [Buffer.from(secret)]) as VerifierPseudonym;
}

export function deriveEpochPseudonym(pseudonym: VerifierPseudonym, epoch: string): EpochPseudonym {
  return digestDomain('sunrey/civic/epoch_pseudonym/v1', [pseudonym, epoch]) as EpochPseudonym;
}

export function deriveNullifier(epochPseudonym: EpochPseudonym, claimId: string, epoch: string): CivicNullifier {
  return digestDomain('sunrey/civic/nullifier/v1', [epochPseudonym, claimId, epoch]) as CivicNullifier;
}

export type VerifierCredentialBody = Readonly<{
  readonly pseudonym: VerifierPseudonym;
  readonly issuerId: string;
  readonly tier: VerifierTier;
  readonly validFromUtc: string;
  readonly validUntilUtc: string;
}>;

export type VerifierCredential = Readonly<{
  readonly body: VerifierCredentialBody;
  readonly signatureSuiteId: string;
  readonly signatureHex: string;
}>;

export type VerifierCredentialPort = Readonly<{
  readonly issuerId: string;
  readonly simulationMode: 'SIMULATION_ISSUER_LINKABLE';
  sign(body: VerifierCredentialBody): VerifierCredential;
  verify(credential: VerifierCredential): boolean;
}>;

export type VerifierIssuerRegistryEvent = Readonly<{
  readonly sequence: number;
  readonly op: 'ADD' | 'REMOVE';
  readonly issuerId: string;
  readonly suiteId: string;
  readonly publicKeyHex: string;
  readonly approvers: readonly string[];
  readonly eventDigest: string;
}>;

export class VerifierIssuerRegistry {
  private readonly log: VerifierIssuerRegistryEvent[] = [];
  private readonly active = new Map<string, { readonly suiteId: string; readonly publicKeyHex: string }>();

  apply(input: {
    readonly op: 'ADD' | 'REMOVE';
    readonly issuerId: string;
    readonly suiteId: string;
    readonly publicKeyHex: string;
    readonly approvers: readonly string[];
  }): VerifierIssuerRegistryEvent {
    const approvers = [...new Set(input.approvers.filter((id) => id.length > 0))].sort(compareCodeUnits);
    if (approvers.length < 2) {
      throw new Error('issuer registry changes need two distinct approvers');
    }
    if (input.op === 'ADD') {
      if (this.active.has(input.issuerId)) {
        throw new Error(`issuer ${input.issuerId} already registered`);
      }
    } else if (!this.active.has(input.issuerId)) {
      throw new Error(`issuer ${input.issuerId} is not registered`);
    }
    const sequence = this.log.length;
    const prev = sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.eventDigest;
    const eventDigest = civicDomainDigest(
      'sunrey/civic/verifier_issuer_registry_event/v1',
      Buffer.concat([
        encodeString(String(sequence)),
        encodeString(input.op),
        encodeString(input.issuerId),
        encodeString(input.suiteId),
        encodeString(input.publicKeyHex),
        encodeString(approvers.join(',')),
        encodeString(prev),
      ]),
    );
    const event: VerifierIssuerRegistryEvent = Object.freeze({
      sequence,
      op: input.op,
      issuerId: input.issuerId,
      suiteId: input.suiteId,
      publicKeyHex: input.publicKeyHex,
      approvers: Object.freeze(approvers),
      eventDigest,
    });
    this.log.push(event);
    if (input.op === 'ADD') {
      this.active.set(input.issuerId, { suiteId: input.suiteId, publicKeyHex: input.publicKeyHex });
    } else {
      this.active.delete(input.issuerId);
    }
    return event;
  }

  isActive(issuerId: string): boolean {
    return this.active.has(issuerId);
  }

  snapshotDigest(): string {
    const rows = [...this.active.entries()]
      .sort(([a], [b]) => compareCodeUnits(a, b))
      .map(([issuerId, row]) => `${issuerId}|${row.suiteId}|${row.publicKeyHex}`);
    return civicDomainDigest('sunrey/civic/verifier_issuer_registry_snapshot/v1', encodeString(rows.join('\n')));
  }

  readonly events = (): readonly VerifierIssuerRegistryEvent[] => Object.freeze([...this.log]);
}

export type EpochRegistration = Readonly<{
  readonly epoch: string;
  readonly epochPseudonym: EpochPseudonym;
  readonly credential: VerifierCredential;
  readonly subjectConflicts: readonly string[];
  readonly languages: readonly string[];
  readonly registeredAtUtc: string;
  readonly registrationDigest: string;
}>;

export class EpochVerifierRegistry {
  private readonly log: EpochRegistration[] = [];
  private readonly byPsiE = new Map<string, EpochRegistration>();

  register(input: {
    readonly epoch: string;
    readonly epochPseudonym: EpochPseudonym;
    readonly credential: VerifierCredential;
    readonly credentialPort: VerifierCredentialPort;
    readonly issuerRegistry: VerifierIssuerRegistry;
    readonly nowUtc: string;
    readonly subjectConflicts: readonly string[];
    readonly languages: readonly string[];
  }): EpochRegistration {
    const { credential, body } = { credential: input.credential, body: input.credential.body };
    if (this.byPsiE.has(input.epochPseudonym)) {
      throw new Error('duplicate epoch pseudonym registration');
    }
    if (!input.issuerRegistry.isActive(body.issuerId)) {
      throw new Error('issuer not registered');
    }
    if (!input.credentialPort.verify(credential)) {
      throw new Error('invalid credential signature');
    }
    if (input.nowUtc < body.validFromUtc || input.nowUtc >= body.validUntilUtc) {
      throw new Error('credential outside validity window');
    }
    const registrationDigest = civicDomainDigest(
      'sunrey/civic/epoch_verifier_registration/v1',
      Buffer.concat([
        encodeString(input.epoch),
        encodeString(input.epochPseudonym),
        encodeString(body.pseudonym),
        encodeString(body.issuerId),
        encodeString(body.tier),
        encodeString([...input.subjectConflicts].sort(compareCodeUnits).join(',')),
        encodeString([...input.languages].sort(compareCodeUnits).join(',')),
        encodeString(input.nowUtc),
      ]),
    );
    const row: EpochRegistration = Object.freeze({
      epoch: input.epoch,
      epochPseudonym: input.epochPseudonym,
      credential,
      subjectConflicts: Object.freeze([...input.subjectConflicts].sort(compareCodeUnits)),
      languages: Object.freeze([...input.languages].sort(compareCodeUnits)),
      registeredAtUtc: input.nowUtc,
      registrationDigest,
    });
    this.log.push(row);
    this.byPsiE.set(input.epochPseudonym, row);
    return row;
  }

  get(epochPseudonym: EpochPseudonym): EpochRegistration | undefined {
    return this.byPsiE.get(epochPseudonym);
  }

  snapshot(): readonly EpochRegistration[] {
    return Object.freeze([...this.log]);
  }

  registryRootDigest(): string {
    const leaves = this.log.map((row) => row.registrationDigest).sort(compareCodeUnits);
    if (leaves.length === 0) {
      return civicDomainDigest('sunrey/civic/epoch_verifier_registry_root/v1', Buffer.from('empty', 'utf8'));
    }
    return civicDomainDigest('sunrey/civic/epoch_verifier_registry_root/v1', encodeString(leaves.join('|')));
  }
}