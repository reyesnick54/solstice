export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export function isOk<T, E>(result: Result<T, E>): result is { readonly ok: true; readonly value: T } {
  return result.ok;
}

export type PrismNativeDvpPort = {
  hold(input: {
    readonly lockId: string;
    readonly owner: string;
    readonly assetId: string;
    readonly quantityScaled: bigint;
  }): Result<{ lockId: string }, { readonly code: string; readonly message: string }>;
  release(lockId: string): Result<{ released: true }, { code: string; message: string }>;
  atomicDeliveryVersusPayment(input: {
    readonly assetSender: string;
    readonly assetRecipient: string;
    readonly assetId: string;
    readonly assetQuantity: bigint;
    readonly contraSender: string;
    readonly contraRecipient: string;
    readonly contraAssetId: string;
    readonly contraQuantity: bigint;
  }): Result<{ settled: true }, { code: string; message: string }>;
  transfer(input: {
    readonly sender: string;
    readonly recipient: string;
    readonly assetId: string;
    readonly quantityScaled: bigint;
  }): Result<{ transferred: true }, { code: string; message: string }>;
};

export type PrismFiatLiquidityPort = {
  readonly reserve: (input: {
    readonly reservationId: string;
    readonly ownerRef: string;
    readonly currency: string;
    readonly amountMinor: bigint;
  }) => Result<{ reserved: true }, { code: string }>;
  readonly settle: (input: {
    readonly reservationId: string;
    readonly fromRef: string;
    readonly toRef: string;
    readonly amountMinor: bigint;
  }) => Result<{ settled: true }, { code: string }>;
};