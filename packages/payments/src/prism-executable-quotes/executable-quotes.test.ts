import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { createCorrelationBundle } from '../../../sff-shared-foundations/src/correlation/correlation.ts';
import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '../../../sff-shared-foundations/src/version.ts';
import type { EconomicSettlementCapsule } from '../../../sff-shared-foundations/src/objects/types.ts';
import { bindQuoteValidityToCapsule } from './capsule-binding.ts';
import { computeOrderBookDepth } from './depth.ts';
import { benchmarkReservationContention } from './benchmark.ts';
import { recoverReservationsAfterRestart } from './recovery.ts';
import { buildExecutableQuote, evaluateReprice, quoteExpired, rejectForbiddenPriceSource } from './quote-service.ts';
import { createPrismExecutableQuotesRuntime } from './runtime.ts';
import { SimulatedExternalLiquidityPort } from './simulated-liquidity-port.ts';
import type { ExecutionProtectionPolicy } from './types.ts';

const NOW = asUtcInstant('2026-11-29T04:00:00.000Z');
const LATER = asUtcInstant('2026-11-29T04:10:00.000Z');

const baseProtections: ExecutionProtectionPolicy = Object.freeze({
  minimumReceivedMinor: null,
  maximumTotalCostMinor: null,
  maximumSlippageBps: 500n,
  partialFillAllowed: true,
  timeInForce: null,
});

function sampleCapsule(): EconomicSettlementCapsule {
  return Object.freeze({
    schema: sffObjectSchema('settlement-capsule'),
    protocolVersion: SFF_PROTOCOL_VERSION,
    objectId: 'capsule_sim_1',
    commitmentId: 'cmt_capsule_1',
    privacyClass: 'INSTITUTIONAL_CONFIDENTIAL',
    correlation: createCorrelationBundle({
      bundleId: 'bundle_sim_1',
      economicMessageId: 'msg_1',
      userOrAgentIntentId: 'intent_1',
      financialAuthorizationId: null,
      reservationId: null,
      executionId: null,
      externalSettlementId: null,
      accountingEntryIds: Object.freeze([]),
      evidenceIds: Object.freeze([]),
      finalReceiptId: null,
      createdAt: NOW,
    }),
    replay: Object.freeze({ nonce: 'nonce_capsule', expiresAt: LATER }),
    createdAt: NOW,
    capsuleLabel: 'PRISM_SIM',
    legs: Object.freeze([]),
    settlementMode: 'ATOMIC',
  });
}

const levels = [
  { priceUnits: 100n, quantityScaled: 1_000_000n },
  { priceUnits: 110n, quantityScaled: 2_000_000n },
  { priceUnits: 120n, quantityScaled: 5_000_000n },
];

describe('SFF3-026 PRISM executable quotations', () => {
  it('computes multi-level order-book depth with exact bigint arithmetic', () => {
    const depth = computeOrderBookDepth({
      side: 'BUY',
      requestedQuantityScaled: 2_500_000n,
      levels,
      takerFeeBps: 25n,
      feeCurrency: 'USD',
      basePrecision: 6,
    });
    assert.equal(depth.executableQuantity, 2_500_000n);
    assert.equal(depth.remainingUnfilledQuantity, 0n);
    assert.equal(depth.priceLevels.length, 2);
    assert.ok(depth.expectedAveragePriceUnits !== null);
    assert.ok(depth.fees.length <= 1);
    if (depth.fees.length === 1) {
      assert.equal(depth.fees[0]!.feeCode, 'TAKER');
    }
  });

  it('reports insufficient depth and protection violations', () => {
    const depth = computeOrderBookDepth({
      side: 'BUY',
      requestedQuantityScaled: 20_000_000n,
      levels,
      takerFeeBps: 0n,
      feeCurrency: 'USD',
      basePrecision: 6,
    });
    assert.ok(depth.remainingUnfilledQuantity > 0n);
    const built = buildExecutableQuote({
      quoteId: 'q_depth',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 20_000_000n,
      principalId: 'cust_1',
      protections: Object.freeze({ ...baseProtections, partialFillAllowed: false, timeInForce: 'FOK' }),
      reserveLiquidity: false,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_depth',
      issuer: 'exchange_sim',
      liquiditySource: 'MARKET_MAKER_INVENTORY',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 30_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 42n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_42',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    assert.equal(built.quote?.classification, 'INDICATIVE');
    assert.equal(built.quote?.guaranteedExecution, false);
  });

  it('rejects PEVE and related sources as executable price authorities', () => {
    assert.throws(() => rejectForbiddenPriceSource('PEVE'), /forbidden/);
    assert.throws(() => rejectForbiddenPriceSource('HIN_SCORE'), /forbidden/);
  });

  it('expires quotes during authorization', () => {
    const built = buildExecutableQuote({
      quoteId: 'q_exp',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 1_000_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: false,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_exp',
      issuer: 'exchange_sim',
      liquiditySource: 'MARKET_MAKER_INVENTORY',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 1_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 1n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_1',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    assert.ok(built.quote);
    assert.ok(quoteExpired(built.quote!, LATER));
  });

  it('prevents concurrent double reservation against one pool', async () => {
    const runtime = createPrismExecutableQuotesRuntime({
      now: () => NOW,
      pools: [
        Object.freeze({
          source: 'FIAT_AVAILABLE',
          assetOrCurrency: 'USD',
          availableMinor: 10_000n,
          reservedMinor: 0n,
        }),
      ],
    });
    const built = buildExecutableQuote({
      quoteId: 'q_conc',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 1_000_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: true,
      settlementCapsuleRef: 'capsule_sim_1',
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_base',
      issuer: 'exchange_sim',
      liquiditySource: 'FIAT_AVAILABLE',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 3n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_3',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    assert.ok(built.quote);
    const first = await runtime.reservations.requestReservation({
      quote: built.quote!,
      now: NOW,
      principalId: 'cust_1',
      settlementCapsuleRef: 'capsule_sim_1',
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_r1',
      port: null,
    });
    assert.ok(first.ok);
    const second = await runtime.reservations.requestReservation({
      quote: built.quote!,
      now: NOW,
      principalId: 'cust_2',
      settlementCapsuleRef: 'capsule_sim_1',
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_r2',
      port: null,
    });
    assert.equal(second.ok, false);
  });

  it('replays reservation idempotency and blocks unauthorized reuse', async () => {
    const runtime = createPrismExecutableQuotesRuntime({
      now: () => NOW,
      pools: [
        Object.freeze({
          source: 'FIAT_AVAILABLE',
          assetOrCurrency: 'USD',
          availableMinor: 10_000n,
          reservedMinor: 0n,
        }),
      ],
    });
    const built = buildExecutableQuote({
      quoteId: 'q_idem',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 500_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: true,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_q',
      issuer: 'exchange_sim',
      liquiditySource: 'FIAT_AVAILABLE',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 4n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_4',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    const reserve = await runtime.reservations.requestReservation({
      quote: built.quote!,
      now: NOW,
      principalId: 'cust_1',
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_same',
      port: null,
    });
    assert.ok(reserve.ok);
    const replay = await runtime.reservations.requestReservation({
      quote: built.quote!,
      now: NOW,
      principalId: 'cust_1',
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_same',
      port: null,
    });
    assert.ok(replay.ok);
    assert.equal(replay.reservation.reservationId, reserve.reservation.reservationId);
    const stolen = runtime.reservations.consumeReservation(reserve.reservation.reservationId, 100n, 'cust_other');
    assert.equal(stolen, null);
  });

  it('handles provider mismatch and uncertain external recovery', async () => {
    const port = new SimulatedExternalLiquidityPort('EXTERNAL_PROVIDER', ['bad_idem'], true);
    const runtime = createPrismExecutableQuotesRuntime({ now: () => NOW });
    const built = buildExecutableQuote({
      quoteId: 'q_ext',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 500_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: true,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_ext',
      issuer: 'exchange_sim',
      liquiditySource: 'EXTERNAL_PROVIDER',
      priceSource: 'AUTHENTICATED_PROVIDER_QUOTE',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 5n,
        observedAt: NOW,
        sourceId: 'provider_sim',
        bindingDigest: 'bind_provider',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    const bad = await runtime.reservations.requestReservation({
      quote: built.quote!,
      now: NOW,
      principalId: 'cust_1',
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'bad_idem',
      port,
    });
    assert.equal(bad.ok, false);

    runtime.store.registerPool(
      Object.freeze({
        source: 'EXTERNAL_PROVIDER',
        assetOrCurrency: 'USD',
        availableMinor: 0n,
        reservedMinor: 0n,
      }),
    );
    const ok = await runtime.reservations.requestReservation({
      quote: built.quote!,
      now: NOW,
      principalId: 'cust_1',
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'good_idem',
      port,
    });
    assert.ok(ok.ok);
    const recovered = await recoverReservationsAfterRestart({
      store: runtime.store,
      persisted: runtime.store.list(),
      now: NOW,
      externalPorts: [port],
    });
    assert.ok(recovered.some((r) => r.lifecycle === 'ACTIVE'));
  });

  it('binds quote and reservation validity to settlement capsules', () => {
    const built = buildExecutableQuote({
      quoteId: 'q_cap',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 1_000_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: false,
      settlementCapsuleRef: 'capsule_sim_1',
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_cap',
      issuer: 'exchange_sim',
      liquiditySource: 'MARKET_MAKER_INVENTORY',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 6n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_6',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    const validity = bindQuoteValidityToCapsule({
      capsule: sampleCapsule(),
      quote: built.quote!,
      reservation: null,
      now: NOW,
    });
    assert.equal(validity.valid, true);
    assert.ok(validity.quoteCommitmentDigest);
  });

  it('requires reauthorization when repricing exceeds approved slippage', () => {
    const prior = buildExecutableQuote({
      quoteId: 'q_old',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 1_000_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: false,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_old',
      issuer: 'exchange_sim',
      liquiditySource: 'MARKET_MAKER_INVENTORY',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 100n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels: [{ priceUnits: 100n, quantityScaled: 5_000_000n }],
      marketReference: Object.freeze({
        sequence: 7n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_7',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    }).quote!;
    const next = buildExecutableQuote({
      quoteId: 'q_new',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 1_000_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: false,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_new',
      issuer: 'exchange_sim',
      liquiditySource: 'MARKET_MAKER_INVENTORY',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 100n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels: [{ priceUnits: 150n, quantityScaled: 5_000_000n }],
      marketReference: Object.freeze({
        sequence: 8n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_8',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    }).quote!;
    const reprice = evaluateReprice(prior, next, 100n);
    assert.equal(reprice.required, true);
    assert.ok(reprice.reasons.includes('REPRICE_OUTSIDE_APPROVED_LIMITS'));
  });

  it('benchmarks quote computation and reservation contention', async () => {
    const runtime = createPrismExecutableQuotesRuntime({
      now: () => NOW,
      pools: [
        Object.freeze({
          source: 'FIAT_AVAILABLE',
          assetOrCurrency: 'USD',
          availableMinor: 50_000n,
          reservedMinor: 0n,
        }),
      ],
    });
    const built = buildExecutableQuote({
      quoteId: 'q_bench',
      marketId: 'SUNREY_USD',
      side: 'BUY',
      sourceAsset: 'USD',
      destinationAsset: 'SUNREY',
      requestedQuantityScaled: 100_000n,
      principalId: 'cust_1',
      protections: baseProtections,
      reserveLiquidity: true,
      settlementCapsuleRef: null,
      reservationAuthority: 'ea_sim',
      idempotencyKey: 'idem_bench',
      issuer: 'exchange_sim',
      liquiditySource: 'FIAT_AVAILABLE',
      priceSource: 'ORDER_BOOK_DEPTH',
      quoteTtlMs: 60_000,
      maxPermittedSlippageBps: 500n,
      takerFeeBps: 0n,
      fxRate: null,
      now: NOW,
      levels,
      marketReference: Object.freeze({
        sequence: 9n,
        observedAt: NOW,
        sourceId: 'exchange_ops',
        bindingDigest: 'bind_9',
      }),
      guardPolicy: Object.freeze({
        maxPriceDeviationBps: 2_000n,
        maxMarketDataAgeMs: 60_000,
        maxSpreadBps: 500n,
        minDepthQuantity: 1n,
      }),
      referenceMidPriceUnits: 100n,
      basePrecision: 6,
      quoteCurrency: 'USD',
      destinationAmountMinor: 0n,
    });
    const bench = await benchmarkReservationContention({
      runtime,
      quote: built.quote!,
      attempts: 20,
      reserveInput: {
        principalId: 'cust_1',
        settlementCapsuleRef: null,
        reservationAuthority: 'ea_sim',
        idempotencyKey: 'bench',
        port: null,
      },
      quoteCompute: () => {
        computeOrderBookDepth({
          side: 'BUY',
          requestedQuantityScaled: 100_000n,
          levels,
          takerFeeBps: 0n,
          feeCurrency: 'USD',
          basePrecision: 6,
        });
      },
    });
    assert.ok(bench.attempts === 20);
    assert.ok(bench.quoteComputeMsP50 >= 0);
  });
});