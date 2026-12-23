import { bbsProofVerifyWithPseudonym } from '@solstice/security/bbs';

import {
  BBS_CREDENTIAL_DISCLOSED_INDEXES,
  bbsCredentialSignatureDigest,
  encodeVerifierCredentialMessages,
  type BbsVerifierCredentialV1,
  weekIdInInclusiveRange,
} from './bbs-credentials.ts';
import {
  civicBbsPseudonymWireId,
  epochVerifierContextBytes,
  trackRecordVerifierContextBytes,
} from './pseudonym-context.ts';
import type { BbsVerifierCredentialHoldings } from './bbs-credentials.ts';
import type { VerifierIssuerRecord } from './identity.ts';

export const BBS_EPOCH_REGISTRATION_SCHEMA = 'cip.bbs_epoch_registration.v1' as const;

export type BbsEpochRegistrationPresentationV1 = Readonly<{
  readonly schemaVersion: typeof BBS_EPOCH_REGISTRATION_SCHEMA;
  readonly credential: BbsVerifierCredentialV1;
  readonly epochPseudonym: string;
  readonly epochProofHex: string;
  readonly recordPseudonym: string;
  readonly recordProofHex: string;
  readonly presentationHeaderHex: string;
}>;

function fromHex(hex: string): Uint8Array {
  return new Uint8Array(Buffer.from(hex, 'hex'));
}

export async function buildBbsEpochRegistrationPresentation(input: {
  readonly holdings: BbsVerifierCredentialHoldings;
  readonly epochId: string;
}): Promise<BbsEpochRegistrationPresentationV1> {
  const { bbsProofGenWithPseudonym } = await import('@solstice/security/bbs');
  const header = fromHex(input.holdings.credential.headerHex);
  const ph = new TextEncoder().encode(bbsCredentialSignatureDigest(input.holdings.signature));
  const proofBase = {
    PK: input.holdings.issuerPublicKey,
    signature: input.holdings.signature,
    header,
    ph,
    nym_secret: input.holdings.nymSecret,
    messages: input.holdings.messages,
    disclosed_indexes: [...BBS_CREDENTIAL_DISCLOSED_INDEXES],
    committed_messages: input.holdings.committedMessages,
    secret_prover_blind: input.holdings.secretProverBlind,
  };
  const epochBundle = await bbsProofGenWithPseudonym({
    ...proofBase,
    context_id: epochVerifierContextBytes(input.epochId),
  });
  const recordBundle = await bbsProofGenWithPseudonym({
    ...proofBase,
    context_id: trackRecordVerifierContextBytes(),
  });
  return Object.freeze({
    schemaVersion: BBS_EPOCH_REGISTRATION_SCHEMA,
    credential: input.holdings.credential,
    epochPseudonym: civicBbsPseudonymWireId(epochBundle.pseudonym),
    epochProofHex: Buffer.from(epochBundle.proof).toString('hex'),
    recordPseudonym: civicBbsPseudonymWireId(recordBundle.pseudonym),
    recordProofHex: Buffer.from(recordBundle.proof).toString('hex'),
    presentationHeaderHex: Buffer.from(ph).toString('hex'),
  });
}

export type VerifyBbsPresentationRefusal =
  | 'ISSUER_KEY_MISMATCH'
  | 'PRESENTATION_INVALID'
  | 'CREDENTIAL_OUT_OF_RANGE'
  | 'EPOCH_PSEUDONYM_MISMATCH'
  | 'RECORD_PSEUDONYM_MISMATCH';

export async function verifyBbsEpochRegistrationPresentation(input: {
  readonly presentation: BbsEpochRegistrationPresentationV1;
  readonly epochId: string;
  readonly issuer: VerifierIssuerRecord;
}): Promise<{ readonly ok: true } | { readonly ok: false; readonly code: VerifyBbsPresentationRefusal }> {
  const credential = input.presentation.credential;
  if (credential.issuerId !== input.issuer.issuerId) {
    return { ok: false, code: 'ISSUER_KEY_MISMATCH' };
  }
  if (
    !weekIdInInclusiveRange(input.epochId, credential.validFromWeek, credential.validUntilWeek)
  ) {
    return { ok: false, code: 'CREDENTIAL_OUT_OF_RANGE' };
  }
  const pk = fromHex(input.issuer.publicKeyHex);
  const signature = fromHex(credential.signatureHex);
  if (signature.length === 0 || pk.length === 0) {
    return { ok: false, code: 'ISSUER_KEY_MISMATCH' };
  }
  const header = fromHex(credential.headerHex);
  const ph = fromHex(input.presentation.presentationHeaderHex);
  const expectedPh = new TextEncoder().encode(bbsCredentialSignatureDigest(signature));
  if (Buffer.from(ph).compare(Buffer.from(expectedPh)) !== 0) {
    return { ok: false, code: 'PRESENTATION_INVALID' };
  }
  const disclosedMessages = [...encodeVerifierCredentialMessages(credential)];
  const verifyOne = async (context: Buffer, pseudonymHex: string, proofHex: string) =>
    bbsProofVerifyWithPseudonym({
      PK: pk,
      proof: fromHex(proofHex),
      pseudonym: fromHex(pseudonymHex),
      context_id: context,
      L: disclosedMessages.length,
      header,
      ph,
      disclosed_messages: disclosedMessages,
      disclosed_committed_messages: [],
      disclosed_indexes: [...BBS_CREDENTIAL_DISCLOSED_INDEXES],
      disclosed_committed_indexes: [],
    });
  const epochOk = await verifyOne(
    epochVerifierContextBytes(input.epochId),
    input.presentation.epochPseudonym,
    input.presentation.epochProofHex,
  );
  if (!epochOk) {
    return { ok: false, code: 'PRESENTATION_INVALID' };
  }
  const recordOk = await verifyOne(
    trackRecordVerifierContextBytes(),
    input.presentation.recordPseudonym,
    input.presentation.recordProofHex,
  );
  if (!recordOk) {
    return { ok: false, code: 'PRESENTATION_INVALID' };
  }
  return { ok: true };
}