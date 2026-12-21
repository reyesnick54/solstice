import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { DomainEventLog } from '../../../events/src/events.ts';
import { ComplianceFabric } from '../../../kernel/src/compliance/fabric.ts';
import { MarketSurveillanceService } from '../service.ts';
import type { ObservedOrder } from '../types.ts';
import {
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SIMULATION_USD_MARKET_ID,
  SKYREY_SUNREY_MARKET_ID,
} from './markets.ts';
import { observeSkyReySpotMarket } from './observe.ts';
import { openSkyReySurveillanceCaseFromAlert } from './service.ts';
import type { SkyReyChainProtocolEvent, SkyReyTradeObservation } from './settlement-window.ts';

const NOW = asUtcInstant('2026-12-15T12:00:00.000Z');

function surveillance() {
  const clock = new FrozenClock(NOW);
  return new MarketSurveillanceService({
    evidence: new EvidenceVault(clock),
    events: new DomainEventLog(),
    clock,
  });
}

function sellOrder(id: string, account: string, qty: bigint, block: bigint): ObservedOrder {
  return {
    orderId: id,
    accountId: account,
    beneficialParticipantId: `p_${account}`,
    marketId: SKYREY_SUNREY_MARKET_ID,
    side: 'SELL',
    quantity: qty,
    remaining: 0n,
    status: 'FILLED',
    createdAt: NOW,
  };
}

function buyOrder(id: string, account: string, qty: bigint): ObservedOrder {
  return {
    orderId: id,
    accountId: account,
    beneficialParticipantId: `p_${account}`,
    marketId: SKYREY_SUNREY_MARKET_ID,
    side: 'BUY',
    quantity: qty,
    remaining: 0n,
    status: 'FILLED',
    createdAt: NOW,
  };
}

function trade(
  tradeId: string,
  makerOrderId: string,
  takerOrderId: string,
  maker: string,
  taker: string,
  qty: bigint,
  blockHeight: bigint,
): SkyReyTradeObservation {
  return {
    tradeId,
    marketId: SKYREY_SUNREY_MARKET_ID,
    makerOrderId,
    takerOrderId,
    makerAccountId: maker,
    takerAccountId: taker,
    makerParticipantId: `p_${maker}`,
    takerParticipantId: `p_${taker}`,
    quantity: qty,
    priceUnits: 1_000_000n,
    matchedAt: NOW,
    blockHeight,
  };
}

describe('SkyRey spot market surveillance', () => {
  it('covers SKY/SUN, SKY/MOON, and SKY/SIMULATION_USD with the standard detector suite', () => {
    for (const marketId of [SKYREY_SUNREY_MARKET_ID, SKYREY_MOONREY_MARKET_ID, SKYREY_SIMULATION_USD_MARKET_ID]) {
      const alerts = observeSkyReySpotMarket(
        {
          marketId,
          orders: [],
          trades: [
            {
              tradeId: `self_${marketId}`,
              marketId,
              makerOrderId: 'o1',
              takerOrderId: 'o2',
              makerAccountId: 'a1',
              takerAccountId: 'a2',
              makerParticipantId: 'same',
              takerParticipantId: 'same',
              quantity: 2n,
              priceUnits: 100n,
              matchedAt: NOW,
              blockHeight: 10n,
            },
          ],
          chainEvents: [],
          currentBlockHeight: 20n,
        },
        NOW,
      );
      assert.equal(alerts.length, 1);
      assert.equal(alerts[0]!.kind, 'SELF_TRADING');
    }
  });

  it('raises wash, spoof, layering, coordinated, and abnormal-volume patterns on SKY/SUN', () => {
    const orders: ObservedOrder[] = [
      {
        orderId: 'c1',
        accountId: 'spoof',
        beneficialParticipantId: 'p_spoof',
        marketId: SKYREY_SUNREY_MARKET_ID,
        side: 'SELL',
        quantity: 8n,
        remaining: 0n,
        status: 'CANCELLED',
        createdAt: NOW,
        cancelledAt: NOW,
      },
      {
        orderId: 'c2',
        accountId: 'spoof',
        beneficialParticipantId: 'p_spoof',
        marketId: SKYREY_SUNREY_MARKET_ID,
        side: 'SELL',
        quantity: 9n,
        remaining: 0n,
        status: 'CANCELLED',
        createdAt: NOW,
        cancelledAt: NOW,
      },
      {
        orderId: 'c3',
        accountId: 'spoof',
        beneficialParticipantId: 'p_spoof',
        marketId: SKYREY_SUNREY_MARKET_ID,
        side: 'SELL',
        quantity: 7n,
        remaining: 0n,
        status: 'CANCELLED',
        createdAt: NOW,
        cancelledAt: NOW,
      },
      buyOrder('buy1', 'taker', 1n),
    ];
    const trades: SkyReyTradeObservation[] = [
      trade('t_wash', 'o1', 'o2', 'wash_a', 'wash_b', 3n, 40n),
      trade('t_opp', 'other', 'buy1', 'other', 'taker', 1n, 41n),
      ...Array.from({ length: 7 }, (_, index) =>
        trade(`vol_${index}`, 'mv1', 'mv2', 'vol_a', 'vol_b', 3n, BigInt(50 + index)),
      ),
    ];
    const alerts = observeSkyReySpotMarket(
      {
        marketId: SKYREY_SUNREY_MARKET_ID,
        linkedAccounts: { wash_a: 'cluster', wash_b: 'cluster' },
        orders,
        trades,
        chainEvents: [],
        currentBlockHeight: 60n,
      },
      NOW,
    );
    const kinds = new Set(alerts.map((row) => row.kind));
    assert.equal(kinds.has('WASH_TRADING_PATTERN'), true);
    assert.equal(kinds.has('COORDINATED_ACCOUNTS_CANDIDATE'), true);
    assert.equal(kinds.has('LAYERING_CANDIDATE'), true);
    assert.equal(kinds.has('SPOOFING_CANDIDATE'), true);
    assert.equal(kinds.has('ORDER_CANCEL_BURST'), true);
    assert.equal(kinds.has('ABNORMAL_VOLUME'), true);
  });

  it('raises no alerts for routine SkyRey activity without manipulation patterns', () => {
    const orders = [sellOrder('s1', 'seller', 2n, 5n), buyOrder('b1', 'buyer', 2n)];
    const trades = [trade('routine', 's1', 'b1', 'seller', 'buyer', 2n, 6n)];
    const alerts = observeSkyReySpotMarket(
      {
        marketId: SKYREY_SUNREY_MARKET_ID,
        orders,
        trades,
        chainEvents: [
          {
            eventId: 'emit-1',
            kind: 'EMIT_EPOCH',
            blockHeight: 8n,
            epoch: 1n,
            affectedAddresses: [],
          },
        ],
        currentBlockHeight: 10n,
      },
      NOW,
    );
    assert.equal(alerts.length, 0);
  });

  it('fires the settlement-window detector on a pre-reversal sell spike for the affected account', () => {
    const rewardAccount = 'acct_reward';
    const orders = [
      sellOrder('hist1', rewardAccount, 100n, 10n),
      sellOrder('hist2', rewardAccount, 100n, 20n),
      sellOrder('dump', rewardAccount, 50_000_000n, 99n),
      buyOrder('buy_liq', 'liquidity', 50_000_000n),
    ];
    const trades = [
      trade('th1', 'hist1', 'buy_liq', rewardAccount, 'liquidity', 100n, 10n),
      trade('th2', 'hist2', 'buy_liq', rewardAccount, 'liquidity', 100n, 20n),
      trade('tdump', 'dump', 'buy_liq', rewardAccount, 'liquidity', 50_000_000n, 99n),
    ];
    const reversal: SkyReyChainProtocolEvent = {
      eventId: 'rev-epoch-3',
      kind: 'REVERSAL',
      blockHeight: 100n,
      epoch: 3n,
      affectedAddresses: [rewardAccount],
    };
    const alerts = observeSkyReySpotMarket(
      {
        marketId: SKYREY_SUNREY_MARKET_ID,
        orders,
        trades,
        chainEvents: [reversal],
        currentBlockHeight: 105n,
      },
      NOW,
    );
  const settlementAlerts = alerts.filter((row) => row.kind === 'SETTLEMENT_WINDOW_TRADING_CANDIDATE');
    assert.equal(settlementAlerts.length, 1);
    assert.deepEqual(settlementAlerts[0]!.subjectRefs, [rewardAccount]);
  });

  it('replay yields identical alerts and records evidence plus a human review case', () => {
    const svc = surveillance();
    const clock = new FrozenClock(NOW);
    const fabric = new ComplianceFabric({ clock });
    const input = {
      marketId: SKYREY_SUNREY_MARKET_ID,
      orders: [sellOrder('s', 'acct_reward', 50_000_000n, 99n), buyOrder('b', 'liquidity', 50_000_000n)],
      trades: [trade('t', 's', 'b', 'acct_reward', 'liquidity', 50_000_000n, 99n)],
      chainEvents: [
        {
          eventId: 'rev-replay',
          kind: 'REVERSAL' as const,
          blockHeight: 100n,
          epoch: 2n,
          affectedAddresses: ['acct_reward'],
        },
      ],
      currentBlockHeight: 105n,
    };
    const first = svc.observeSkyReySpot(input);
    const second = svc.observeSkyReySpot(input);
    assert.deepEqual(first, second);
    const settlement = first.find((row) => row.kind === 'SETTLEMENT_WINDOW_TRADING_CANDIDATE');
    assert.ok(settlement);
    const opened = openSkyReySurveillanceCaseFromAlert(fabric, settlement, 'GB');
    assert.ok(opened);
    assert.equal(opened.opened.caseType, 'AML_ALERT');
  });
});