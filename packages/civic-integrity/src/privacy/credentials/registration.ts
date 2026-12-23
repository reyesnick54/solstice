import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../../graph/canonical-instant.ts';
import {
  epochPseudonym,
  recordPseudonym,
  verifierPseudonymFromSecret,
  type EpochVerifierRegistration,
  type VerifierIssuerRegistry,
} from '../../verification/identity.ts';
import { utcWeekIndex } from '../week.ts';
import { credentialMessages, proverCommitmentFromSecret, verifyBlindCredentialSignature } from './bbs.ts';
import { issuerAcceptsEpoch } from './revocation-policy.ts';
import type {
  BlindCredentialPresentationV1,
  BlindVerifierCredentialV1,
  CredentialRegistrationRefusal,
  CredentialRegistrationResult,
} from './types.ts';

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type BlindEpochVerifierRegistry = Readonly<{
  register(input: {
    readonly epochId: string;
    readonly credential: BlindVerifierCredentialV1;
    readonly presentation: BlindCredentialPresentationV1;
    readonly proverSecret: Uint8Array;
    readonly epochPseudonym: string;
    readonly issuerPublicKey: Uint8Array;
    readonly subjectConflictIds: readonly string[];
    readonly languages: readonly string[];
    readonly registeredAtUtc: UtcInstant;
    readonly emergencyRevokedFromEpochId: string | null;
    readonly issuerRegistry: VerifierIssuerRegistry;
  }): Promise<CredentialRegistrationResult>;
  entries(): readonly EpochVerifierRegistration[];
}>;

export function createBlindEpochVerifierRegistry(): BlindEpochVerifierRegistry & {
  readonly _internalLog: EpochVerifierRegistration[];
} {
  const log: EpochVerifierRegistration[] = [];
  const byEpochPseudonym = new Map<string, EpochVerifierRegistration>();

  return {
    _internalLog: log,
    async register(input) {
      const refuse = (code: CredentialRegistrationRefusal): CredentialRegistrationResult => ({ ok: false, code });
      const at = requireCanonicalCegUtcInstant(input.registeredAtUtc);
      const week = utcWeekIndex(at);
      if (week < input.credential.validFromWeek) {
        return refuse('CREDENTIAL_NOT_YET_VALID');
      }
      if (week > input.credential.validUntilWeek) {
        return refuse('CREDENTIAL_EXPIRED');
      }
      if (!issuerAcceptsEpoch(input.credential.issuerId, input.epochId, input.emergencyRevokedFromEpochId, input.issuerRegistry)) {
        return refuse('ISSUER_EMERGENCY_REVOKED');
      }
      if (!input.issuerRegistry.get(input.credential.issuerId)) {
        return refuse('ISSUER_NOT_REGISTERED');
      }
      const expectedCommitment = proverCommitmentFromSecret(input.proverSecret);
      if (expectedCommitment !== input.credential.proverCommitmentHex) {
        return refuse('PROVER_COMMITMENT_MISMATCH');
      }
      const messages = credentialMessages(input.credential);
      const signature = Buffer.from(input.credential.signatureHex, 'hex');
      const validSig = await verifyBlindCredentialSignature(input.issuerPublicKey, messages, signature);
      if (!validSig || input.credential.credentialDigest !== input.presentation.credentialDigest) {
        return refuse('CREDENTIAL_SIGNATURE_INVALID');
      }
      const pseudonym = verifierPseudonymFromSecret(input.proverSecret);
      const rp = recordPseudonym(pseudonym);
      const expectedPsi = epochPseudonym(pseudonym, input.epochId);
      if (expectedPsi !== input.epochPseudonym) {
        return refuse('EPOCH_PSEUDONYM_MISMATCH');
      }
      if (byEpochPseudonym.has(input.epochPseudonym)) {
        return refuse('DUPLICATE_EPOCH_PSEUDONYM');
      }
      const subjectConflictIds = [...new Set(input.subjectConflictIds)].sort(compareCodeUnits);
      const languages = [...new Set(input.languages.filter((l) => l.length > 0))].sort(compareCodeUnits);
      const sequence = log.length;
      const prev = sequence === 0 ? '0'.repeat(64) : log[sequence - 1]!.registrationDigest;
      const registrationDigest = civicRecordDigest('sunrey/civic/epoch_verifier_registration/v1', {
        sequence,
        epochId: input.epochId,
        epochPseudonym: input.epochPseudonym,
        recordPseudonym: rp,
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
        recordPseudonym: rp,
        issuerId: input.credential.issuerId,
        tier: input.credential.tier,
        credentialDigest: input.credential.credentialDigest,
        subjectConflictIds: Object.freeze(subjectConflictIds),
        languages: Object.freeze(languages),
        registeredAtUtc: at,
        registrationDigest,
      });
      log.push(registration);
      byEpochPseudonym.set(input.epochPseudonym, registration);
      return { ok: true, registration };
    },
    entries() {
      return Object.freeze([...log]);
    },
  };
}