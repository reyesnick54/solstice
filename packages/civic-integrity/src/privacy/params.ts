/** Wave 7 privacy plane — testnet revocation parameters (non-consensus). */

export const SKYREY_REVOCATION_PARAMS_TESTNET_V1 = Object.freeze({
  parameterSetId: 'skyrey.privacy.revocation.params.testnet.v1',
  reasonCodes: Object.freeze(['MISCONDUCT', 'CREDENTIAL_EXPIRED_EARLY', 'ISSUER_INITIATED', 'COMPROMISED']),
});

export type SkyReyRevocationReasonCode = (typeof SKYREY_REVOCATION_PARAMS_TESTNET_V1.reasonCodes)[number];
