import type { NativeAssetId } from '../protocol/assets.ts';
import type { FeeAssetId } from '../fees/types.ts';
import { SKYREY_COIN_ID } from './constants.ts';
import { isRegisteredNativeAssetId } from './registry.ts';

export type WalletNativeHoldingLine = {
  readonly available: string;
  readonly reserved: string;
  readonly locked: string;
};

export type WalletNativeHoldingsResponse = {
  readonly accountId: string;
  readonly tickerStatus: 'NOT_ASSIGNED';
  readonly SUNREY_COIN: WalletNativeHoldingLine;
  readonly MOONREY_COIN: WalletNativeHoldingLine;
  readonly SKYREY_COIN: WalletNativeHoldingLine;
  readonly note: string;
};

export function formatWalletHoldings(input: {
  readonly accountId: string;
  readonly sunrey: { readonly available: bigint; readonly reserved?: bigint; readonly locked?: bigint };
  readonly moonrey: { readonly available: bigint; readonly reserved?: bigint; readonly locked?: bigint };
  readonly skyrey: { readonly available: bigint; readonly reserved?: bigint; readonly locked?: bigint };
}): WalletNativeHoldingsResponse {
  const line = (row: { readonly available: bigint; readonly reserved?: bigint; readonly locked?: bigint }) =>
    Object.freeze({
      available: row.available.toString(),
      reserved: (row.reserved ?? 0n).toString(),
      locked: (row.locked ?? 0n).toString(),
    });
  return Object.freeze({
    accountId: input.accountId,
    tickerStatus: 'NOT_ASSIGNED',
    SUNREY_COIN: line(input.sunrey),
    MOONREY_COIN: line(input.moonrey),
    SKYREY_COIN: line(input.skyrey),
    note:
      'SUNREY_COIN and MOONREY_COIN reflect fee/native-asset engine or chain RPC; SKYREY_COIN in the dev TS WalletEngine CLI is a local projection until wired to chain holdings',
  });
}

export function walletHoldingAssetId(value: string): NativeAssetId | FeeAssetId | null {
  if (!isRegisteredNativeAssetId(value)) {
    return null;
  }
  if (value === SKYREY_COIN_ID) {
    return SKYREY_COIN_ID;
  }
  return value;
}