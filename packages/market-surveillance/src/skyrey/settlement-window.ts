import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ObservedOrder, ObservedTrade, SurveillanceAlert } from '../types.ts';

export const SKYREY_SETTLEMENT_SURVEILLANCE_KIND = 'SETTLEMENT_WINDOW_TRADING_CANDIDATE' as const;

export type SkyReyChainEventKind = 'SETTLEMENT_ANCHOR' | 'EMIT_EPOCH' | 'REVERSAL';

export type SkyReyChainProtocolEvent = {
  readonly eventId: string;
  readonly kind: SkyReyChainEventKind;
  readonly blockHeight: bigint;
  readonly epoch: bigint;
  /** On-chain addresses or exchange account ids tied to the event (never civic pseudonyms). */
  readonly affectedAddresses: readonly string[];
};

export const SKYREY_SETTLEMENT_WINDOW_BEFORE_BLOCKS = 24n;
export const SKYREY_SETTLEMENT_WINDOW_AFTER_BLOCKS = 6n;
/** Window volume must be at least this multiple of the account's prior average slice. */
export const SKYREY_SETTLEMENT_UNUSUAL_MULTIPLIER = 4n;
export const SKYREY_SETTLEMENT_MIN_WINDOW_VOLUME = 1_000_000n;

export type SkyReyTradeObservation = ObservedTrade & {
  readonly blockHeight: bigint;
};

export function stableSkyReySurveillanceAlertId(
  kind: string,
  marketId: string,
  subjectRefs: readonly string[],
  evidenceRefs: readonly string[],
): string {
  const material = [kind, marketId, ...subjectRefs, ...evidenceRefs].join('\x1e');
  const digest = createHash('sha256').update(material).digest('hex');
  return `sal_${digest.slice(0, 32)}`;
}

function orderSide(orders: readonly ObservedOrder[], orderId: string): ObservedOrder['side'] | null {
  return orders.find((row) => row.orderId === orderId)?.side ?? null;
}

function sellQuantityForAccount(
  accountId: string,
  trade: SkyReyTradeObservation,
  orders: readonly ObservedOrder[],
): bigint {
  if (trade.makerAccountId === accountId) {
    const side = orderSide(orders, trade.makerOrderId);
    return side === 'SELL' ? trade.quantity : 0n;
  }
  if (trade.takerAccountId === accountId) {
    const side = orderSide(orders, trade.takerOrderId);
    return side === 'SELL' ? trade.quantity : 0n;
  }
  return 0n;
}

function totalSellVolume(
  accountId: string,
  trades: readonly SkyReyTradeObservation[],
  orders: readonly ObservedOrder[],
  blockStart: bigint,
  blockEnd: bigint,
): bigint {
  let sum = 0n;
  for (const trade of trades) {
    if (trade.blockHeight < blockStart || trade.blockHeight > blockEnd) {
      continue;
    }
    sum += sellQuantityForAccount(accountId, trade, orders);
  }
  return sum;
}

function accountsSeen(trades: readonly SkyReyTradeObservation[]): readonly string[] {
  const seen = new Set<string>();
  for (const trade of trades) {
    seen.add(trade.makerAccountId);
    seen.add(trade.takerAccountId);
  }
  return Object.freeze([...seen]);
}

function alert(
  marketId: string,
  subjectRefs: readonly string[],
  evidenceRefs: readonly string[],
  now: UtcInstant,
): SurveillanceAlert {
  const kind = SKYREY_SETTLEMENT_SURVEILLANCE_KIND;
  return Object.freeze({
    alertId: stableSkyReySurveillanceAlertId(kind, marketId, subjectRefs, evidenceRefs),
    kind,
    marketId,
    subjectRefs,
    evidenceRefs,
    outputClass: 'CANDIDATE_ALERT',
    legalConclusion: false,
    createdAt: now,
  });
}

/**
 * Flags exchange accounts with unusually large SkyRey sells around protocol settlement events.
 * Uses only chain event metadata and trade facts (I1, I3).
 */
export function detectSettlementWindowTradingCandidates(input: {
  readonly marketId: string;
  readonly orders: readonly ObservedOrder[];
  readonly trades: readonly SkyReyTradeObservation[];
  readonly chainEvents: readonly SkyReyChainProtocolEvent[];
  readonly currentBlockHeight: bigint;
  readonly now: UtcInstant;
}): readonly SurveillanceAlert[] {
  const alerts: SurveillanceAlert[] = [];
  const { marketId, orders, trades, chainEvents, now } = input;

  for (const chainEvent of chainEvents) {
    const windowStart =
      chainEvent.blockHeight > SKYREY_SETTLEMENT_WINDOW_BEFORE_BLOCKS
        ? chainEvent.blockHeight - SKYREY_SETTLEMENT_WINDOW_BEFORE_BLOCKS
        : 0n;
    const windowEnd = chainEvent.blockHeight + SKYREY_SETTLEMENT_WINDOW_AFTER_BLOCKS;

    const candidateAccounts =
      chainEvent.kind === 'REVERSAL'
        ? chainEvent.affectedAddresses
        : accountsSeen(trades);

    for (const accountId of candidateAccounts) {
      const historyEnd = windowStart > 0n ? windowStart - 1n : 0n;
      const baselineSells = totalSellVolume(accountId, trades, orders, 0n, historyEnd);
      const baselineBlocks = historyEnd > 0n ? historyEnd : 1n;
      const windowSells = totalSellVolume(accountId, trades, orders, windowStart, windowEnd);

      if (windowSells < SKYREY_SETTLEMENT_MIN_WINDOW_VOLUME) {
        continue;
      }

      const baselinePerBlock = baselineSells / baselineBlocks;
      const expectedWindow = baselinePerBlock * (windowEnd - windowStart + 1n);
      const unusual =
        windowSells >= expectedWindow * SKYREY_SETTLEMENT_UNUSUAL_MULTIPLIER ||
        (baselineSells === 0n && windowSells >= SKYREY_SETTLEMENT_MIN_WINDOW_VOLUME * 2n);

      if (!unusual) {
        continue;
      }

      alerts.push(
        alert(
          marketId,
          [accountId],
          Object.freeze([chainEvent.eventId, `block:${chainEvent.blockHeight.toString()}`, accountId]),
          now,
        ),
      );
    }
  }

  return Object.freeze(alerts);
}