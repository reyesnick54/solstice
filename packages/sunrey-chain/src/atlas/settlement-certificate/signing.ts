import { atlasSimulationHmacHex, atlasSimulationVerifyHmac } from '../institutional-state/signing-simulation.ts';

import {
  ascCertificateMaterial,
  ascEvidenceBundleRoot,
  assertAscCertificateStatusFinality,
  buildAtlasSettlementCertificate,
  certificateBindingCommitment,
  deriveAscCertificateId,
  type BuildAscBodyInput,
} from './commitment.ts';
import { ASC_SCHEMA_VERSION, ASC_SIGNATURE_DOMAIN } from './constants.ts';
import { commitCanonical } from '../../hash.ts';
import type { AscIssuerSigningSecret, AtlasSettlementCertificate } from './types.ts';

export function ascSignatureMaterial(certificate: AtlasSettlementCertificate): string {
  return commitCanonical({
    domain: ASC_SIGNATURE_DOMAIN,
    certificateMaterial: ascCertificateMaterial(certificate),
    issuerCredentialId: certificate.issuerCredentialId,
    commitmentAlgorithmId: certificate.commitmentAlgorithmId,
  });
}

export type SignAscInput = Omit<BuildAscBodyInput, 'certificateId'> & {
  readonly certificateId?: string;
};

export function signAscCertificate(
  body: SignAscInput,
  signingSecret: AscIssuerSigningSecret,
): AtlasSettlementCertificate {
  if (body.issuerCredentialId !== signingSecret.credentialId) {
    throw new Error('issuer credential mismatch for signing secret');
  }
  if (!assertAscCertificateStatusFinality(body.certificateStatus, body.finalityClassification)) {
    throw new Error(
      `certificate status ${body.certificateStatus} cannot represent finality ${body.finalityClassification}`,
    );
  }
  const certificateId = body.certificateId ?? deriveAscCertificateId(body);
  const binding = certificateBindingCommitment(body.domainBindings);
  const bundle = ascEvidenceBundleRoot(body.evidence);
  const unsigned: AtlasSettlementCertificate = Object.freeze({
    schemaVersion: ASC_SCHEMA_VERSION,
    ...body,
    certificateId,
    certificateBindingCommitment: binding,
    evidenceBundleRoot: bundle,
    issuerSignatureHex: '',
  });
  const signatureHex = atlasSimulationHmacHex(signingSecret.secretUtf8, ascSignatureMaterial(unsigned));
  return buildAtlasSettlementCertificate({
    ...body,
    certificateId,
    issuerSignatureHex: signatureHex,
  });
}

export function verifyAscSignature(
  certificate: AtlasSettlementCertificate,
  signingSecret: AscIssuerSigningSecret,
): boolean {
  if (certificate.issuerSignatureHex.length === 0) {
    return false;
  }
  return atlasSimulationVerifyHmac(
    signingSecret.secretUtf8,
    ascSignatureMaterial(certificate),
    certificate.issuerSignatureHex,
  );
}