export const UNAUTHORIZED_ISSUANCE_TRIGGER_KINDS = [
  'FIAT_FUNDING',
  'STABLECOIN_FUNDING',
  'MACHINE_REGISTRATION',
  'COMMERCIAL_AGREEMENT',
  'CAPACITY_RESERVATION',
  'DATA_SERVICE_DELIVERY',
  'VERIFIED_PRODUCTIVE_ACTIVITY',
  'INSTITUTIONAL_DEPOSIT_CLAIM',
  'MERCHANT_SETTLEMENT',
  'AI_RECOMMENDATION',
  'FINANCIAL_TRANSACTION_VOLUME',
] as const;

export type UnauthorizedIssuanceTriggerKind = (typeof UNAUTHORIZED_ISSUANCE_TRIGGER_KINDS)[number];

export function issuanceTriggerMayMint(kind: UnauthorizedIssuanceTriggerKind): false {
  void kind;
  return false;
}

export function evaluateMonetaryConstitutionGate(input: {
  readonly trigger: UnauthorizedIssuanceTriggerKind;
  readonly chunkedMintAuthorityPresent: boolean;
}): { readonly mayMint: false; readonly reason: string } {
  if (input.chunkedMintAuthorityPresent) {
    return Object.freeze({
      mayMint: false,
      reason: 'Chunk 71 mint path requires ceremony beyond integration triggers',
    });
  }
  return Object.freeze({
    mayMint: false,
    reason: `Trigger ${input.trigger} cannot independently mint SR or MR`,
  });
}