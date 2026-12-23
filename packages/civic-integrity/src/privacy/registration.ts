/**
 * Wave 7 epoch registration with BBS presentation and registration nullifier spend set.
 */

import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { EpochVerifierRegistration, VerifierIssuerRegistry } from '../verification/identity.ts';
import {
  buildBbsRegistrationPresentation,
  disclosedIssuerFromPresentation,
  disclosedTierFromPresentation,
  issueBbsVerifierCredential,
  verifyBbsRegistrationPresentation,
  type BbsRegistrationPresentation,
  type BbsVerifierCredentialBundle,
  type BbsVerifierIssuerMaterial,
} from './bbs-credentials.ts';
import { epochRegistrationNullifier } from './nullifiers.ts';
import { privacyEpochPseudonym, privacyRecordPseudonym } from './pseudonyms.ts';

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type EpochRegistrationNullifierSpend = Readonly<{
  readonly epochId: string;
  readonly nullifier: string;
  readonly spendDigest: string;
}>;

/** Append-only spent registration nullifiers (digest only; no identity fields). */
export class EpochRegistrationNullifierLedger {
  private readonly spent = new Map<string, EpochRegistrationNullifierSpend>();

  private key(epochId: string, nullifier: string): string {
    return `${epochId}\0${nullifier}`;
  }

  isSpent(epochId: string, nullifier: string): boolean {
    return this.spent.has(this.key(epochId, nullifier));
  }

  spend(epochId: string, nullifier: string): EpochRegistrationNullifierSpend {
    const k = this.key(epochId, nullifier);
    if (this.spent.has(k)) {
      throw new Error('epoch registration nullifier already spent');
    }
    const spendDigest = civicRecordDigest('sunrey/civic/epoch_registration_nullifier/v1', {
      epochId,
      nullifier,
    });
    const record = Object.freeze({ epochId, nullifier, spendDigest });
    this.spent.set(k, record);
    return record;
  }

  entries(): readonly EpochRegistrationNullifierSpend[] {
    return Object.freeze([...this.spent.values()]);
  }
}

export type PrivacyEpochRegistrationRefusal =
  | 'NULLIFIER_ALREADY_SPENT'
  | 'PRESENTATION_INVALID'
  | 'ISSUER_NOT_REGISTERED'
  | 'EPOCH_PSEUDONYM_MISMATCH'
  | 'DUPLICATE_EPOCH_PSEUDONYM';

export type PrivacyEpochRegistrationResult =
  | { readonly ok: true; readonly registration: EpochVerifierRegistration }
  | { readonly ok: false; readonly code: PrivacyEpochRegistrationRefusal };

export class PrivacyEpochVerifierRegistry {
  private readonly log: EpochVerifierRegistration[] = [];
  private readonly byEpochPseudonym = new Map<string, EpochVerifierRegistration>();
  private readonly issuerRegistry: VerifierIssuerRegistry;
  private readonly nullifierLedger: EpochRegistrationNullifierLedger;

  constructor(
    issuerRegistry: VerifierIssuerRegistry,
    nullifierLedger: EpochRegistrationNullifierLedger = new EpochRegistrationNullifierLedger(),
  ) {
    this.issuerRegistry = issuerRegistry;
    this.nullifierLedger = nullifierLedger;
  }

  async register(input: {
    readonly epochId: string;
    readonly masterSecret: Uint8Array;
    readonly credential: BbsVerifierCredentialBundle;
    readonly presentation: BbsRegistrationPresentation;
    readonly registrationNullifier: string;
    readonly epochPseudonym: string;
    readonly subjectConflictIds: readonly string[];
    readonly languages: readonly string[];
    readonly registeredAtUtc: UtcInstant;
  }): Promise<PrivacyEpochRegistrationResult> {
    const expectedNullifier = epochRegistrationNullifier(input.masterSecret, input.epochId);
    if (expectedNullifier !== input.registrationNullifier) {
      return { ok: false, code: 'PRESENTATION_INVALID' };
    }
    if (this.nullifierLedger.isSpent(input.epochId, input.registrationNullifier)) {
      return { ok: false, code: 'NULLIFIER_ALREADY_SPENT' };
    }
    const issuerId = disclosedIssuerFromPresentation(input.presentation.presentation);
    if (!this.issuerRegistry.get(issuerId)) {
      return { ok: false, code: 'ISSUER_NOT_REGISTERED' };
    }
    if (
      !(await verifyBbsRegistrationPresentation({
        presentation: input.presentation.presentation,
        expectedIssuerId: issuerId,
        atUtc: input.registeredAtUtc,
      }))
    ) {
      return { ok: false, code: 'PRESENTATION_INVALID' };
    }
    const expectedPsi = privacyEpochPseudonym(input.masterSecret, input.epochId);
    if (expectedPsi !== input.epochPseudonym) {
      return { ok: false, code: 'EPOCH_PSEUDONYM_MISMATCH' };
    }
    if (this.byEpochPseudonym.has(input.epochPseudonym)) {
      return { ok: false, code: 'DUPLICATE_EPOCH_PSEUDONYM' };
    }
    this.nullifierLedger.spend(input.epochId, input.registrationNullifier);
    const at = requireCanonicalCegUtcInstant(input.registeredAtUtc);
    const tier = disclosedTierFromPresentation(input.presentation.presentation);
    const subjectConflictIds = [...new Set(input.subjectConflictIds)].sort(compareCodeUnits);
    const languages = [...new Set(input.languages.filter((l) => l.length > 0))].sort(compareCodeUnits);
    const sequence = this.log.length;
    const prev = sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.registrationDigest;
    const recordPseudonymValue = privacyRecordPseudonym(input.masterSecret);
    const registrationDigest = civicRecordDigest('sunrey/civic/epoch_verifier_registration/v1', {
      sequence,
      epochId: input.epochId,
      epochPseudonym: input.epochPseudonym,
      recordPseudonym: recordPseudonymValue,
      issuerId,
      tier,
      credentialDigest: input.presentation.credentialDigestHex,
      subjectConflictIds,
      languages,
      registeredAtUtc: at,
      prev,
    });
    const registration = Object.freeze({
      sequence,
      epochId: input.epochId,
      epochPseudonym: input.epochPseudonym,
      recordPseudonym: recordPseudonymValue,
      issuerId,
      tier,
      credentialDigest: input.presentation.credentialDigestHex,
      subjectConflictIds: Object.freeze(subjectConflictIds),
      languages: Object.freeze(languages),
      registeredAtUtc: at,
      registrationDigest,
    });
    this.log.push(registration);
    this.byEpochPseudonym.set(input.epochPseudonym, registration);
    return { ok: true, registration };
  }

  nullifierLedgerView(): EpochRegistrationNullifierLedger {
    return this.nullifierLedger;
  }

  entries(): readonly EpochVerifierRegistration[] {
    return Object.freeze([...this.log]);
  }
}

export async function preparePrivacyRegistration(input: {
  readonly issuer: BbsVerifierIssuerMaterial;
  readonly masterSecret: Uint8Array;
  readonly epochId: string;
  readonly tier: 'BASIC' | 'ESTABLISHED';
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly presentationNonce: Uint8Array;
}): Promise<{
  readonly credential: BbsVerifierCredentialBundle;
  readonly presentation: BbsRegistrationPresentation;
  readonly epochPseudonym: string;
  readonly registrationNullifier: string;
}> {
  const credential = await issueBbsVerifierCredential({
    issuer: input.issuer,
    masterSecret: input.masterSecret,
    tier: input.tier,
    validFromUtc: input.validFromUtc,
    validUntilUtc: input.validUntilUtc,
  });
  const presentation = await buildBbsRegistrationPresentation({
    credential,
    epochId: input.epochId,
    nonce: input.presentationNonce,
  });
  return Object.freeze({
    credential,
    presentation,
    epochPseudonym: privacyEpochPseudonym(input.masterSecret, input.epochId),
    registrationNullifier: epochRegistrationNullifier(input.masterSecret, input.epochId),
  });
}