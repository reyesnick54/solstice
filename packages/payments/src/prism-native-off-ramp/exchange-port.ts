import type { UtcInstant } from '../../../domain/src/time.ts';
import type { NativeAssetSaleIntent } from './types.ts';

export type OffRampNativePosition = {
  readonly available: bigint;
  readonly reserved: bigint;
  readonly pendingSettlement: bigint;
};

export type OffRampSellOrderResult =
  | { readonly ok: true; readonly orderId: string }
  | { readonly ok: false; readonly reason: string };

export type OffRampOrderSync = {
  readonly status: string;
  readonly executedQuantity: bigint;
  readonly grossProceedsMinor: bigint;
};

export type OffRampExchangePort = {
  readonly ensureLiquidity: () => void;
  readonly registerCustomer: (input: {
    readonly customerId: string;
    readonly usdAccountId: string;
    readonly sunrey?: bigint;
    readonly moonrey?: bigint;
    readonly usdMinor?: bigint;
  }) => void;
  readonly exchangeAccountId: (customerId: string) => string | null;
  readonly usdAccountId: (customerId: string) => string | null;
  readonly nativePosition: (customerId: string, nativeAssetId: NativeAssetSaleIntent['nativeAssetId']) => OffRampNativePosition;
  readonly walletRegistered: (customerId: string) => boolean;
  readonly indicativePriceUnits: (nativeAssetId: NativeAssetSaleIntent['nativeAssetId']) => bigint | null;
  readonly reserveNativeForSale: (input: {
    readonly saleId: string;
    readonly customerId: string;
    readonly nativeAssetId: NativeAssetSaleIntent['nativeAssetId'];
    readonly quantity: bigint;
  }) => { readonly ok: true; readonly reservationId: string } | { readonly ok: false; readonly reason: string };
  readonly releaseNativeReservation: (saleId: string) => void;
  readonly placeSellOrder: (input: {
    readonly customerId: string;
    readonly nativeAssetId: NativeAssetSaleIntent['nativeAssetId'];
    readonly quantity: bigint;
    readonly priceUnits: bigint;
    readonly now: UtcInstant;
    readonly clientOrderId: string;
  }) => OffRampSellOrderResult;
  readonly cancelOrder: (customerId: string, orderId: string) => { readonly ok: true } | { readonly ok: false; readonly reason: string };
  readonly syncOrder: (orderId: string, usdAccountId: string) => OffRampOrderSync;
  readonly availableUsd: (usdAccountId: string) => bigint;
  readonly reserveUsd: (
    usdAccountId: string,
    minor: bigint,
  ) => { readonly ok: true; readonly holdId: string } | { readonly ok: false; readonly code: string };
  readonly releaseUsd: (holdId: string) => void;
};