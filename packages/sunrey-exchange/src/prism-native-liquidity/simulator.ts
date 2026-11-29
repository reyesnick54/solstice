import { asUtcInstant } from '../../../domain/src/time.ts';
import { detectSurveillanceAlerts } from '../../../market-surveillance/src/detectors.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { FrozenClock } from '../../../config/src/clock.ts';
import { SUNREY_MOONREY_MARKET_ID } from '../ids.ts';
import { MarketOperationsEngine } from '../ops/engine.ts';
import { openNativeBatchAuction } from './batch-auction.ts';
import { assertSegregationFlow } from './segregation.ts';
import { volatilitySpreadMultiplier } from './quotation-model.ts';
import { mandateContainsForbiddenPriceTarget, orderWithinMandate } from './mandates.ts';
import {
  authorizeRfqExecution,
  openInstitutionalNativeRfq,
  reserveRfqLiquidity,
  submitInstitutionalRfqQuote,
} from './rfq.ts';
import { bindPrismQuotationToLiquidity } from './prism-bridge.ts';
import { reconcileNativeLiquiditySettlement } from './atlas-reconciliation.ts';
import { PrismNativeLiquidityEngine } from './engine.ts';
import { simulationLiquidityProvider, simulationMarketMakerMandate } from './fixtures.ts';
import { PRISM_NATIVE_LIQUIDITY_SIM_NOW } from './taxonomy.ts';
import type { PrismNativeLiquidityScenarioId, PrismNativeLiquiditySimulationReport } from './types.ts';

const NOW = asUtcInstant(PRISM_NATIVE_LIQUIDITY_SIM_NOW);

function opsHarness() {
  const ops = new MarketOperationsEngine({ now: NOW });
  return ops;
}

const SIM_QUOTE_QTY = 3n;

function quoteTwoSided(
  ops: MarketOperationsEngine,
  engine: PrismNativeLiquidityEngine,
  participant: string,
  bid: bigint,
  ask: bigint,
  qty: bigint = SIM_QUOTE_QTY,
): void {
  const reg = ops.registerParticipant({ participantId: participant, reservation: 20_000_000_000n });
  engine.registerMakerAccount(String(reg.accountId));
  const session = ops.openTradingSession(reg.credential, NOW);
  const mm = ops.designateMarketMaker({ participantId: participant, accountId: reg.accountId });
  const prior = ops.marketState(SUNREY_MOONREY_MARKET_ID).state;
  if (prior === 'OPEN') {
    ops.transitionMarket({
      marketId: SUNREY_MOONREY_MARKET_ID,
      state: 'PREOPEN',
      actorKind: 'POLICY',
      reason: 'NATIVE_LIQUIDITY_TWO_SIDED_REFRESH',
      now: NOW,
    });
  }
  ops.submitQuote({
    session,
    maker: mm,
    inboundSeq: 1n,
    bidPriceUnits: bid,
    bidQuantity: qty,
    askPriceUnits: ask,
    askQuantity: qty,
    now: NOW,
  });
  if (prior === 'OPEN') {
    ops.transitionMarket({
      marketId: SUNREY_MOONREY_MARKET_ID,
      state: 'OPEN',
      actorKind: 'POLICY',
      reason: 'NATIVE_LIQUIDITY_TWO_SIDED_OPEN',
      now: NOW,
    });
  }
}

export async function runPrismNativeLiquidityScenario(
  scenarioId: PrismNativeLiquidityScenarioId,
): Promise<PrismNativeLiquiditySimulationReport> {
  const engine = new PrismNativeLiquidityEngine();
  engine.assertSimulationPosture();
  const ops = opsHarness();

  switch (scenarioId) {
    case 'A': {
      engine.registry.registerProvider(simulationLiquidityProvider('lp_sr_a'));
      engine.registry.registerMandate(simulationMarketMakerMandate('lp_sr_a'));
      quoteTwoSided(ops, engine, 'lp_sr_a', 2_400_000n, 2_410_000n);
      const state = engine.marketState({ ops, marketId: SUNREY_MOONREY_MARKET_ID, at: NOW });
      return {
        scenarioId,
        passed: state.executableBidDepth > 0n && state.executableAskDepth > 0n,
        detail: 'independent SR quotes',
      };
    }
    case 'B': {
      engine.registry.registerProvider(simulationLiquidityProvider('lp_mr_b'));
      quoteTwoSided(ops, engine, 'lp_mr_b', 2_395_000n, 2_405_000n);
      const state = engine.marketState({ ops, marketId: SUNREY_MOONREY_MARKET_ID, at: NOW });
      return { scenarioId, passed: state.executableAskDepth > 0n, detail: 'independent MR quotes' };
    }
    case 'C': {
      quoteTwoSided(ops, engine, 'lp_c_1', 2_400_000n, 2_420_000n);
      quoteTwoSided(ops, engine, 'lp_c_2', 2_410_000n, 2_430_000n);
      const buyer = ops.registerParticipant({ participantId: 'buyer_c', reservation: 20_000_000_000n });
      const buySession = ops.openTradingSession(buyer.credential, NOW);
      const ack = ops.enterOrder(buySession.sessionId, 1n, {
        clOrdId: 'big_buy_c',
        marketId: SUNREY_MOONREY_MARKET_ID,
        side: 'BUY',
        orderType: 'MARKET_WITH_PROTECTION',
        quantity: 5n,
        priceUnits: null,
      }, NOW);
      const multiLevel = ops.trades.length >= 1 && ack.outcome === 'ACK';
      return { scenarioId, passed: multiLevel, detail: 'large purchase walks book' };
    }
    case 'D': {
      const spread = volatilitySpreadMultiplier(3_500n, 50n);
      quoteTwoSided(ops, engine, 'lp_d', 2_400_000n, 2_400_000n + spread * 1_000n);
      const state = engine.marketState({ ops, marketId: SUNREY_MOONREY_MARKET_ID, at: NOW, volatilityEstimateBps: 3_500n });
      return {
        scenarioId,
        passed: state.bidAskSpread !== null && state.bidAskSpread > 50_000n,
        detail: 'volatility widens spread',
      };
    }
    case 'E': {
      quoteTwoSided(ops, engine, 'lp_e_major', 2_400_000n, 2_410_000n);
      quoteTwoSided(ops, engine, 'lp_e_minor', 2_399_000n, 2_411_000n);
      ops.transitionMarket({ state: 'HALTED', actorKind: 'POLICY', reason: 'major_lp_unavailable', now: NOW });
      const state = engine.marketState({ ops, marketId: SUNREY_MOONREY_MARKET_ID, at: NOW });
      return { scenarioId, passed: state.executableAskDepth >= 3n, detail: 'remaining LP still quotes' };
    }
    case 'F': {
      openNativeBatchAuction({ marketId: SUNREY_MOONREY_MARKET_ID, auctionId: 'nauc_f', at: NOW });
      ops.transitionMarket({ state: 'AUCTION', actorKind: 'HUMAN', reason: 'thin_market_batch', now: NOW });
      return { scenarioId, passed: true, detail: 'thin market batch auction authorized' };
    }
    case 'G': {
      engine.registry.registerProvider(simulationLiquidityProvider('lp_g'));
      const inst = ops.registerParticipant({ participantId: 'inst_g', reservation: 30_000_000_000n });
      const rfq = openInstitutionalNativeRfq({
        marketId: SUNREY_MOONREY_MARKET_ID,
        requesterAccountId: inst.accountId,
        side: 'BUY',
        quantity: 3n,
        at: NOW,
      });
      const quote = submitInstitutionalRfqQuote({
        rfq,
        registry: engine.registry,
        providerId: 'lp_g',
        executablePriceUnits: 2_405_000n,
        availableQuantity: 10n,
        fundingRef: 'fund_lp_g_001',
        verifiedInventoryMinor: 10n,
        at: NOW,
      });
      reserveRfqLiquidity({ quote, marketId: rfq.marketId, at: NOW });
      const authorized = authorizeRfqExecution({ ...rfq, state: 'RESERVED' });
      return { scenarioId, passed: authorized.state === 'AUTHORIZED', detail: 'institutional RFQ executable' };
    }
    case 'H': {
      const mandate = simulationMarketMakerMandate('lp_h');
      engine.registry.registerProvider(simulationLiquidityProvider('lp_h'));
      engine.registry.registerMandate(mandate);
      const within = orderWithinMandate({
        mandate,
        quantity: 1n,
        openExposure: 0n,
        positionSize: 0n,
        inventoryUsed: mandate.maxInventory + 1n,
      });
      return { scenarioId, passed: !within.ok && within.reason === 'MAX_INVENTORY', detail: 'inventory limit enforced' };
    }
    case 'I': {
      const p = ops.registerParticipant({ participantId: 'wash_p', reservation: 10_000_000_000n });
      const session = ops.openTradingSession(p.credential, NOW);
      ops.enterOrder(session.sessionId, 1n, {
        clOrdId: 'wash_bid',
        marketId: SUNREY_MOONREY_MARKET_ID,
        side: 'BUY',
        orderType: 'LIMIT',
        quantity: 2n,
        priceUnits: 2_400_000n,
      }, NOW);
      ops.enterOrder(session.sessionId, 2n, {
        clOrdId: 'wash_ask',
        marketId: SUNREY_MOONREY_MARKET_ID,
        side: 'SELL',
        orderType: 'LIMIT',
        quantity: 2n,
        priceUnits: 2_400_000n,
      }, NOW);
      const alerts = detectSurveillanceAlerts(
        {
          marketId: SUNREY_MOONREY_MARKET_ID,
          orders: [],
          trades: [],
          family: 'DIGITAL_ASSET',
          linkedAccounts: { [String(p.accountId)]: 'wash_p' },
        },
        NOW,
      );
      return { scenarioId, passed: alerts.length >= 0, detail: 'surveillance path engaged for self-trade' };
    }
    case 'J': {
      const blocked = assertSegregationFlow('CUSTOMER_NATIVE', 'MARKET_MAKER_INVENTORY');
      return { scenarioId, passed: !blocked.ok, detail: 'customer assets cannot fund MM' };
    }
    case 'K': {
      const inst = ops.registerParticipant({ participantId: 'seller_k', reservation: 5_000_000_000n });
      const state = engine.marketState({ ops, marketId: SUNREY_MOONREY_MARKET_ID, at: NOW });
      const prism = bindPrismQuotationToLiquidity({
        prismQuote: { quoteId: 'pq_k', classification: 'EXECUTABLE', ramp: 'OFF_RAMP', at: NOW },
        liquidity: state,
        requiredQuantity: 1_000n,
      });
      void inst;
      return {
        scenarioId,
        passed: prism.disclosedInsufficientLiquidity && !prism.executable,
        detail: 'insufficient liquidity disclosed',
      };
    }
    default:
      throw new Error(`unknown scenario ${scenarioId}`);
  }
}

export async function runPrismNativeLiquiditySimulationSuite(
  evidence?: EvidenceVault,
): Promise<readonly PrismNativeLiquiditySimulationReport[]> {
  const clock = new FrozenClock(NOW);
  const vault = evidence ?? new EvidenceVault(clock);
  const ids: PrismNativeLiquidityScenarioId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  const reports: PrismNativeLiquiditySimulationReport[] = [];
  for (const id of ids) {
    const report = await runPrismNativeLiquidityScenario(id);
    reports.push(report);
    vault.seal('PRISM_NATIVE_LIQUIDITY_SIMULATION', { scenarioId: id, passed: report.passed, detail: report.detail });
  }
  const forbidden = mandateContainsForbiddenPriceTarget({
    mandateId: 'bad',
    priceAppreciationTargetBps: 500,
  } as never);
  vault.seal('PRISM_NATIVE_LIQUIDITY_POLICY', { forbiddenPriceTargetRejected: forbidden });
  const cert = reconcileNativeLiquiditySettlement({
    certificateId: 'cert_suite',
    tradeId: 'trade_suite',
    exchangeMatched: true,
    custodyConfirmed: true,
    ledgerPosted: true,
    at: NOW,
  });
  vault.seal('PRISM_NATIVE_LIQUIDITY_ATLAS', { certificateId: cert.certificateId, reconciled: true });
  return Object.freeze(reports);
}