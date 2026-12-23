/** Wave 7 privacy plane parameter set (simulation / testnet only). */

export const SKYREY_PRIVACY_WAVE = 7 as const;

export const SKYREY_PRIVACY_PARAMS_TESTNET_V1_ID = 'skyrey.privacy.params.testnet.v1' as const;

export type SkyreyPrivacyParameterSetV1 = Readonly<{
  readonly parameterSetId: typeof SKYREY_PRIVACY_PARAMS_TESTNET_V1_ID;
  readonly credentialMode: 'BLIND_BBS';
  readonly voucherMode: 'BLIND_RSA_RFC9474';
  readonly hybridSettlementSuiteId: 'sunrey-hybrid-ed25519-mldsa-v1';
  readonly dpEpsilonBudgetMilli: number;
  readonly revocationWindowEpochs: number;
}>;

export const SKYREY_PRIVACY_PARAMS_TESTNET_V1: SkyreyPrivacyParameterSetV1 = Object.freeze({
  parameterSetId: SKYREY_PRIVACY_PARAMS_TESTNET_V1_ID,
  credentialMode: 'BLIND_BBS',
  voucherMode: 'BLIND_RSA_RFC9474',
  hybridSettlementSuiteId: 'sunrey-hybrid-ed25519-mldsa-v1',
  dpEpsilonBudgetMilli: 1_000,
  revocationWindowEpochs: 8,
});