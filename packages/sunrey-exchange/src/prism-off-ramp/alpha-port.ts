import { randomUUID } from 'node:crypto';

import { asUtcInstant, type UtcInstant } from '../../../domain/src/time.ts';
import {
  ALPHA_MARKET_INSTRUMENT_MRC_USD,
  ALPHA_MARKET_INSTRUMENT_SRC_USD,
  MOONREY_COIN_NATIVE_ASSET_ID,
  SUNREY_COIN_NATIVE_ASSET_ID,
  asOrderId,
} from '../ids.ts';
import type { DigitalOrder } from '../types.ts';
import { createAlphaExchangeSandbox } from '../alpha/sandbox.ts';
import type {
  OffRampExchangePort,
  OffRampNativePosition,
  OffRampOrderSync,
} from '../../../payments/src/prism-native-off-ramp/exchange-port.ts';
import type { NativeAssetSaleIntent } from '../../../payments/src/prism-native-off-ramp/types.ts';

function marketRefFor(asset: NativeAssetSaleIntent['nativeAssetId']): string {
  return asset === 'SUNREY_COIN' ? ALPHA_MARKET_INSTRUMENT_SRC_USD : ALPHA_MARKET_INSTRUMENT_MRC_USD;
}

function chainAssetId(asset: NativeAssetSaleIntent['nativeAssetId']): string {
  return asset === 'SUNREY_COIN' ? SUNREY_COIN_NATIVE_ASSET_ID : MOONREY_COIN_NATIVE_ASSET_ID;
}

export function createAlphaOffRampExchangePort(input?: { readonly now?: UtcInstant }): OffRampExchangePort & {
  readonly sandbox: ReturnType<typeof createAlphaExchangeSandbox>;
} {
  const now = input?.now ?? asUtcInstant('2026-11-29T12:00:00.000Z');
  const sandbox = createAlphaExchangeSandbox({ now });
  const reservations = new Map<string, string>();
  const bySale = new Map<string, { readonly lockId: string; readonly accountId: string; readonly assetId: string }>();
  const activeByWallet = new Map<string, string>();
  let liquidityReady = false;

  function syncOrder(orderId: string, usdAccountId: string): OffRampOrderSync {
    const order = sandbox.alpha.orders.get(asOrderId(orderId));
    if (!order) {
      return { status: 'UNKNOWN', executedQuantity: 0n, grossProceedsMinor: 0n };
    }
    const fills = sandbox.alpha.trades.filter((t) => t.takerOrderId === order.orderId || t.makerOrderId === order.orderId);
    let executed = order.filledQuantity?.scaledUnits ?? 0n;
    let gross = 0n;
    for (const fill of fills) {
      gross += fill.quoteAmount.minorUnits;
      executed += fill.quantity.scaledUnits;
    }
    if (fills.length === 0 && order.status === 'FILLED') {
      executed = order.quantity.scaledUnits;
      gross = (executed * (order.limitPrice?.priceUnits ?? 0n)) / 1_000_000n;
    }
    void usdAccountId;
    return { status: order.status, executedQuantity: executed, grossProceedsMinor: gross };
  }

  const port: OffRampExchangePort = {
    ensureLiquidity() {
      if (liquidityReady) {
        return;
      }
      sandbox.seedParticipant({
        participantId: 'offramp_liquidity_maker',
        usdAccountId: 'acct_offramp_maker_usd',
        usdMinor: 10_000_000_000n,
        sunrey: 10_000_000_000n,
        moonrey: 10_000_000_000n,
      });
      sandbox.alpha.placeOrder({
        participantId: 'offramp_liquidity_maker',
        marketRef: ALPHA_MARKET_INSTRUMENT_SRC_USD,
        side: 'BUY',
        quantity: 500_000_000n,
        priceUnits: 10_000n,
        now,
      });
      sandbox.alpha.placeOrder({
        participantId: 'offramp_liquidity_maker',
        marketRef: ALPHA_MARKET_INSTRUMENT_MRC_USD,
        side: 'BUY',
        quantity: 500_000_000n,
        priceUnits: 10_000n,
        now,
      });
      liquidityReady = true;
    },
    registerCustomer(input) {
      sandbox.seedParticipant({
        participantId: input.customerId,
        usdAccountId: input.usdAccountId,
        usdMinor: input.usdMinor ?? 0n,
        sunrey: input.sunrey ?? 0n,
        moonrey: input.moonrey ?? 0n,
      });
    },
    exchangeAccountId(customerId) {
      return sandbox.alpha.participants.get(customerId)?.accountId ?? null;
    },
    usdAccountId(customerId) {
      return sandbox.alpha.participants.get(customerId)?.usdAccountId ?? null;
    },
    nativePosition(customerId, nativeAssetId) {
      const participant = sandbox.alpha.participants.get(customerId);
      if (!participant) {
        return { available: 0n, reserved: 0n, pendingSettlement: 0n };
      }
      const assetId = chainAssetId(nativeAssetId);
      const position = sandbox.clearing.position(participant.accountId, assetId);
      return Object.freeze({
        available: position.available,
        reserved: position.reserved,
        pendingSettlement: position.pendingSettlement,
      } satisfies OffRampNativePosition);
    },
    walletRegistered(customerId) {
      return sandbox.alpha.participants.has(customerId);
    },
    indicativePriceUnits(nativeAssetId) {
      const snapshot = sandbox.alpha.snapshot(marketRefFor(nativeAssetId));
      const midFromBook =
        snapshot?.bestBid && snapshot?.bestAsk
          ? (snapshot.bestBid.priceUnits + snapshot.bestAsk.priceUnits) / 2n
          : null;
      return snapshot?.lastTrade?.price.priceUnits ?? midFromBook ?? 10_000n;
    },
    reserveNativeForSale(input) {
      const participant = sandbox.alpha.participants.get(input.customerId);
      if (!participant) {
        return { ok: false, reason: 'participant_not_registered' };
      }
      const assetId = chainAssetId(input.nativeAssetId);
      const walletKey = `${participant.accountId}:${assetId}`;
      if (activeByWallet.has(walletKey)) {
        return { ok: false, reason: 'concurrent_sale_reservation' };
      }
      const account = sandbox.clearing.accounts.get(participant.accountId);
      if (!account) {
        return { ok: false, reason: 'unknown_account' };
      }
      const available = sandbox.clearing.position(participant.accountId, assetId).available;
      if (available < input.quantity) {
        return { ok: false, reason: 'insufficient_available_balance' };
      }
      const lockId = `offramp_lock_${randomUUID().replace(/-/g, '')}`;
      sandbox.clearing.chain.lock(lockId, account.custody, assetId, input.quantity);
      const reservationId = `nres_${randomUUID().replace(/-/g, '')}`;
      reservations.set(input.saleId, reservationId);
      bySale.set(input.saleId, { lockId, accountId: participant.accountId, assetId });
      activeByWallet.set(walletKey, reservationId);
      return { ok: true, reservationId };
    },
    releaseNativeReservation(saleId) {
      const row = bySale.get(saleId);
      if (!row) {
        return;
      }
      sandbox.clearing.chain.unlock(row.lockId);
      activeByWallet.delete(`${row.accountId}:${row.assetId}`);
      bySale.delete(saleId);
      reservations.delete(saleId);
    },
    placeSellOrder(input) {
      const placed = sandbox.alpha.placeOrder({
        participantId: input.customerId,
        marketRef: marketRefFor(input.nativeAssetId),
        side: 'SELL',
        quantity: input.quantity,
        priceUnits: input.priceUnits,
        now: input.now,
        clientOrderId: input.clientOrderId,
      });
      if ('ok' in placed && placed.ok === false) {
        return { ok: false, reason: placed.reason };
      }
      return { ok: true, orderId: (placed as DigitalOrder).orderId };
    },
    cancelOrder(customerId, orderId) {
      const result = sandbox.alpha.cancelOrder(customerId, asOrderId(orderId));
      if ('ok' in result && result.ok === false) {
        return { ok: false, reason: result.reason };
      }
      return { ok: true };
    },
    syncOrder,
    availableUsd(usdAccountId) {
      return sandbox.alpha.usd.available(usdAccountId);
    },
    reserveUsd(usdAccountId, minor) {
      const result = sandbox.alpha.usd.reserve(usdAccountId, minor);
      if (!result.ok) {
        return { ok: false, code: result.code };
      }
      return { ok: true, holdId: result.hold.holdId };
    },
    releaseUsd(holdId) {
      sandbox.alpha.usd.release(holdId);
    },
  };

  return Object.assign(port, { sandbox });
}