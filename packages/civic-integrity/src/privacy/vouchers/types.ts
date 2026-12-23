export type BlindSkyReyVoucherV1 = Readonly<{
  readonly schemaVersion: 'cip.blind_skyrey_voucher.v1';
  readonly denominationMinor: bigint;
  readonly epochSettlementDigest: string;
  readonly serialDigest: string;
  readonly signatureHex: string;
}>;

export type VoucherRedemptionRefusal = 'VOUCHER_SIGNATURE_INVALID' | 'VOUCHER_ALREADY_SPENT';