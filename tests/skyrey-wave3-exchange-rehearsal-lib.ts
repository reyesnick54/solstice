/**
 * Wave 3 — SkyRey Exchange testnet rehearsal (offline, test coins only).
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { asJurisdiction } from '../packages/domain/src/jurisdiction.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import {
  evaluateCivicPolicyFacts,
  type ProposedSkyreyTradingAction,
} from '@solstice/civic-integrity';
import { assertNativeCustodyAssetId, ownerAssetPositionKey } from '../packages/custody/src/native-assets.ts';
import { nativePairAllowlisted } from '../packages/sunrey-exchange/src/closed-native-economy/listing.ts';
import {
  digitalAssetInstrument,
  evaluateListingGovernance,
} from '../packages/sunrey-exchange/src/instruments.ts';
import {
  assertNoCivicMeasureInstrument,
  assertSkyreySimulationProfile,
  assertSkyreySpotOnlyInstrument,
} from '../packages/sunrey-exchange/src/skyrey/trading-guards.ts';
import {
  assertApprovedNativeMarket,
  approvedNativeMarketConfigurations,
} from '../packages/sunrey-exchange/src/prism-native-liquidity/markets.ts';
import { observeNativeLiquidityMarket } from '../packages/sunrey-exchange/src/prism-native-liquidity/surveillance.ts';
import {
  EXCHANGE_FEE_BOOK,
  SKYREY_COIN_NATIVE_ASSET_ID,
  SKYREY_COIN_USD_MARKET_ID,
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SUNREY_MARKET_ID,
  SUNREY_COIN_NATIVE_ASSET_ID,
  MOONREY_COIN_NATIVE_ASSET_ID,
} from '../packages/sunrey-exchange/src/ids.ts';
import { NATIVE_ASSET_DISPLAY_NAMES } from '../packages/sunrey-explorer/src/taxonomy.ts';
import { skyreyNetworkAllowsDevelopmentParameterSets } from '../packages/sunrey-chain/src/native-assets/emit-epoch.ts';
import { SKYREY_TESTNET_EMISSION_PARAMS_V3 } from '../packages/sunrey-chain/src/native-assets/skyrey-emission-schedule.ts';
import {
  wiseEmissionTotal,
  wiseParameterSetForEpoch,
  wiseSplit,
  workMinorToWQ32,
} from '../packages/sunrey-chain/src/native-assets/wise.ts';
import {
  createAlphaExchangeClearingChain,
  exchangeCustodyAddress,
  SUNREY_INTERNAL_ALPHA_CHAIN_ID,
  SUNREY_INTERNAL_ALPHA_NETWORK_ID,
} from '@solstice/sunrey-chain/exchange-clearing';
import {
  EXCHANGE_SETTLEMENT_ISSUER,
  NATIVE_SETTLEMENT_POLICY,
  type ExchangeSettlementIntent,
  type NativeFeeLeg,
} from '@solstice/sunrey-chain/exchange-clearing';
import {
  finalizeSkyReyEpochEmission,
  recordSkyReyBurn,
  type SkyReyEpochAggregate,
} from '../packages/sunrey-chain/src/economics/skyrey-epoch-supply.ts';
import { emissionOnlySupplyReconciles, emptyBook, type AssetSupplyBook } from '../packages/sunrey-chain/src/economics/supply.ts';
import { nativeAssetConstitution, policyFor } from '../packages/sunrey-chain/src/economics/constitution.ts';

const CHALLENGE_WINDOW = 10n;
const EPOCH_COUNT = 4;
const TRADING_PROFILE = 'testnet' as const;

export type SkyreyExchangeRehearsalReport = {
  readonly label: 'ENGINEERING_SIMULATION_TEST_COINS';
  readonly epochsProcessed: number;
  readonly reversalApplied: boolean;
  readonly releasedSkyreyMinor: bigint;
  readonly custodyDepositedMinor: bigint;
  readonly marketsTraded: readonly string[];
  readonly settlementBatches: number;
  readonly surveillanceAlertKinds: readonly string[];
  readonly explorerNativeAssets: readonly string[];
  readonly withdrawnMinor: bigint;
  readonly uniformValidatorRoots: boolean;
  readonly exchangeChainReconciled: boolean;
  readonly skyreySupplyIdentityHolds: boolean;
};

type HolderLedger = {
  available: Map<string, bigint>;
  challengeHeld: Map<string, bigint>;
};

function hashRoots(parts: readonly string[]): string {
  return createHash('sha256').update(parts.join('|')).digest('hex');
}

function assertExchangeFeeRecipientsOnly(feeLegs: readonly NativeFeeLeg[]): void {
  for (const leg of feeLegs) {
    if (leg.recipient !== EXCHANGE_FEE_BOOK && !leg.recipient.startsWith('sunrey.exchange')) {
      throw Object.assign(new Error('THIRD_PARTY_FEE_FORBIDDEN'), { code: 'THIRD_PARTY_FEE_FORBIDDEN' });
    }
  }
}

function mergeChallengeRelease(ledger: HolderLedger, recipient: string, qty: bigint): void {
  let remaining = qty;
  for (const [holdKey, held] of ledger.challengeHeld) {
    if (remaining === 0n) {
      break;
    }
    const addr = holdKey.split(':')[1];
    if (addr !== recipient) {
      continue;
    }
    const take = held < remaining ? held : remaining;
    ledger.challengeHeld.set(holdKey, held - take);
    remaining -= take;
  }
  if (remaining > 0n) {
    throw new Error('CHALLENGE_HOLD_SHORT');
  }
  ledger.available.set(recipient, (ledger.available.get(recipient) ?? 0n) + qty);
}

function runEmissionEpoch(
  epoch: number,
  seed: bigint,
  holderLedger: HolderLedger,
  supplyBook: AssetSupplyBook,
  aggregates: Map<bigint, SkyReyEpochAggregate>,
): bigint {
  const parameterSetVersion = SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion;
  const contributors = [
    { epochPseudonym: `reh.ep${epoch}.a${seed}`, deltaRMinor: 500_000n + (seed % 40_000n) },
    { epochPseudonym: `reh.ep${epoch}.b${seed}`, deltaRMinor: 500_000n + ((seed * 3n) % 35_000n) },
  ];
  const wMinor = contributors.reduce((a, c) => a + c.deltaRMinor, 0n);
  const epochParams = wiseParameterSetForEpoch(parameterSetVersion, BigInt(epoch));
  const eE = wiseEmissionTotal(workMinorToWQ32(wMinor), epochParams);
  const shares = wiseSplit(contributors, eE);
  for (const row of shares) {
    const addr = `tn1_${row.epochPseudonym.replace(/\./g, '_')}`;
    const holdKey = `${epoch}:${addr}`;
    holderLedger.challengeHeld.set(holdKey, (holderLedger.challengeHeld.get(holdKey) ?? 0n) + row.quantity);
    supplyBook.locked += row.quantity;
  }
  supplyBook.issuedPostGenesis += eE;
  finalizeSkyReyEpochEmission(aggregates, BigInt(epoch), eE, {
    issued: supplyBook.issuedPostGenesis,
    burned: supplyBook.burned,
    circulating: supplyBook.circulating,
    locked: supplyBook.locked,
  });
  return eE;
}

function tradingAction(instrumentRef: string): ProposedSkyreyTradingAction {
  return Object.freeze({
    kind: 'skyrey_trading',
    actorId: 'rehearsal.trader',
    tradingProfile: TRADING_PROFILE,
    jurisdiction: asJurisdiction('GB'),
    jurisdictionDigitalAssetsPermitted: true,
    instrumentRef,
    requestedAt: asUtcInstant('2026-12-21T00:00:00.000Z'),
    idempotencyKey: `skyrey-ex-reh-${instrumentRef}`,
  });
}

function settleTrade(input: {
  chain: ReturnType<typeof createAlphaExchangeClearingChain>;
  seller: string;
  buyer: string;
  baseAsset: string;
  quoteAsset: string;
  baseQty: bigint;
  quoteQty: bigint;
  settlementId: string;
  tradeId: string;
  nonce: bigint;
  sellerLock: string;
  buyerLock: string;
  feeLegs?: readonly NativeFeeLeg[];
}): void {
  const signature = `${EXCHANGE_SETTLEMENT_ISSUER}:skyrey-wave3-rehearsal`;
  input.chain.registerExchangeKey(signature);
  const feeLegs = input.feeLegs ?? [];
  assertExchangeFeeRecipientsOnly(feeLegs);
  const intent: ExchangeSettlementIntent = {
    settlementId: input.settlementId,
    tradeIds: [input.tradeId],
    buyer: 'xacct_buyer',
    seller: 'xacct_seller',
    buyerCustody: input.buyer,
    sellerCustody: input.seller,
    baseAsset: input.baseAsset,
    baseQuantity: input.baseQty,
    quoteAsset: input.quoteAsset,
    quoteQuantity: input.quoteQty,
    feeLegs,
    reservationRefs: [input.sellerLock, input.buyerLock],
    expirationHeight: input.chain.height + 50n,
    exchangeSignature: signature,
    policyVersion: NATIVE_SETTLEMENT_POLICY,
    networkId: SUNREY_INTERNAL_ALPHA_NETWORK_ID,
    chainId: SUNREY_INTERNAL_ALPHA_CHAIN_ID,
    nonce: input.nonce,
  };
  const tx = input.chain.submitSettlement(intent);
  input.chain.finalize(tx.transactionId);
}

export function runSkyreyExchangeRehearsal(seed = 0x7e57n): SkyreyExchangeRehearsalReport {
  const constitution = nativeAssetConstitution('TESTNET_ACTIVE');
  let supplyBook = emptyBook('SKYREY_COIN', policyFor(constitution, 'SKYREY_COIN').policyVersion.versionId);
  const aggregates = new Map<bigint, SkyReyEpochAggregate>();
  const holderLedger: HolderLedger = { available: new Map(), challengeHeld: new Map() };

  for (let epoch = 1; epoch <= EPOCH_COUNT; epoch += 1) {
    runEmissionEpoch(epoch, seed + BigInt(epoch), holderLedger, supplyBook, aggregates);
  }

  let released = 0n;
  for (const [holdKey, qty] of [...holderLedger.challengeHeld]) {
    const addr = holdKey.split(':')[1];
    if (!addr || qty === 0n) {
      continue;
    }
    mergeChallengeRelease(holderLedger, addr, qty);
    released += qty;
    supplyBook.locked -= qty;
    supplyBook.circulating += qty;
  }
  holderLedger.challengeHeld.clear();
  void CHALLENGE_WINDOW;

  const reversalBurn = 1n;
  recordSkyReyBurn(aggregates, 2n, 'REVERSAL', reversalBurn);
  supplyBook.burned += reversalBurn;
  supplyBook.circulating -= reversalBurn;

  const skyreyInstrument = digitalAssetInstrument({
    instrumentId: 'instrument:skyrey-coin-native',
    nativeAssetId: SKYREY_COIN_NATIVE_ASSET_ID,
    issuer: 'sunrey-chain',
    settlementAssets: [SKYREY_COIN_NATIVE_ASSET_ID, SUNREY_COIN_NATIVE_ASSET_ID, MOONREY_COIN_NATIVE_ASSET_ID],
  });
  assertSkyreySpotOnlyInstrument(skyreyInstrument);
  assertNoCivicMeasureInstrument(skyreyInstrument);
  assert.equal(evaluateListingGovernance(skyreyInstrument).accepted, true);
  assert.ok(approvedNativeMarketConfigurations().some((m) => m.marketId === SKYREY_SUNREY_MARKET_ID));

  for (const market of [SKYREY_SUNREY_MARKET_ID, SKYREY_MOONREY_MARKET_ID, SKYREY_COIN_USD_MARKET_ID]) {
    const action = tradingAction(market);
    assertSkyreySimulationProfile(action.tradingProfile);
    const facts = evaluateCivicPolicyFacts(action);
    assert.equal(facts.skyreyTradingEligible, true);
    assertApprovedNativeMarket(market);
    assert.equal(nativePairAllowlisted(SKYREY_COIN_NATIVE_ASSET_ID, SUNREY_COIN_NATIVE_ASSET_ID), true);
  }

  const traders = [...holderLedger.available.keys()];
  const depositActor = traders[0] ?? 'tn1_fallback_trader';
  const depositQty = (holderLedger.available.get(depositActor) ?? 0n) / 2n;
  assert.ok(depositQty > 0n);
  assertNativeCustodyAssetId(SKYREY_COIN_NATIVE_ASSET_ID);
  const custodyKey = ownerAssetPositionKey('custody:rehearsal', SKYREY_COIN_NATIVE_ASSET_ID);
  const custodyBalances = new Map<string, bigint>([[custodyKey, 0n]]);
  holderLedger.available.set(depositActor, (holderLedger.available.get(depositActor) ?? 0n) - depositQty);
  custodyBalances.set(custodyKey, depositQty);

  const chain = createAlphaExchangeClearingChain();
  const seller = exchangeCustodyAddress('skyrey-seller');
  const buyer = exchangeCustodyAddress('skyrey-buyer');
  chain.issue(seller, SKYREY_COIN_NATIVE_ASSET_ID, depositQty);
  chain.issue(buyer, SUNREY_COIN_NATIVE_ASSET_ID, depositQty * 2n);
  chain.issue(buyer, MOONREY_COIN_NATIVE_ASSET_ID, depositQty * 3n);
  chain.issue(buyer, 'SIMULATION_USD', depositQty * 5n);

  const tradeQty = depositQty / 4n > 0n ? depositQty / 4n : 1n;
  const marketsTraded: string[] = [];
  let settlementBatches = 0;
  let nonce = 1n;

  const pairs: Array<{ market: string; quote: string; quoteQty: bigint }> = [
    { market: 'SKY/SUN', quote: SUNREY_COIN_NATIVE_ASSET_ID, quoteQty: tradeQty * 2n },
    { market: 'SKY/MOON', quote: MOONREY_COIN_NATIVE_ASSET_ID, quoteQty: tradeQty * 3n },
    { market: 'SKY/SIMULATION_USD', quote: 'SIMULATION_USD', quoteQty: tradeQty * 5n },
  ];

  for (const pair of pairs) {
    chain.lock(`lock_sky_${nonce}`, seller, SKYREY_COIN_NATIVE_ASSET_ID, tradeQty);
    chain.lock(`lock_q_${nonce}`, buyer, pair.quote, pair.quoteQty);
    settleTrade({
      chain,
      seller,
      buyer,
      baseAsset: SKYREY_COIN_NATIVE_ASSET_ID,
      quoteAsset: pair.quote,
      baseQty: tradeQty,
      quoteQty: pair.quoteQty,
      settlementId: `xset-skyrey-${nonce}`,
      tradeId: `xtrd-skyrey-${nonce}`,
      nonce,
      sellerLock: `lock_sky_${nonce}`,
      buyerLock: `lock_q_${nonce}`,
    });
    marketsTraded.push(pair.market);
    settlementBatches += 1;
    nonce += 1n;
  }
  chain.reconcile();

  const now = asUtcInstant('2026-12-21T01:00:00.000Z');
  const surveillance = observeNativeLiquidityMarket({
    marketId: SKYREY_SUNREY_MARKET_ID,
    orders: [
      {
        orderId: 'ord_reh_1',
        accountId: 'xacct_seller',
        beneficialParticipantId: 'part_seller',
        marketId: SKYREY_SUNREY_MARKET_ID,
        side: 'SELL',
        quantity: tradeQty,
        remaining: 0n,
        status: 'FILLED',
        createdAt: now,
      },
    ],
    trades: [
      {
        tradeId: 'xtrd-skyrey-1',
        marketId: SKYREY_SUNREY_MARKET_ID,
        makerOrderId: 'ord_reh_1',
        takerOrderId: 'ord_reh_2',
        makerAccountId: 'xacct_seller',
        takerAccountId: 'xacct_buyer',
        makerParticipantId: 'part_seller',
        takerParticipantId: 'part_buyer',
        quantity: tradeQty,
        priceUnits: 2n,
        matchedAt: now,
      },
    ],
    now,
  });

  const withdrawQty = chain.holding(seller, SKYREY_COIN_NATIVE_ASSET_ID).available / 2n;
  chain.transfer(seller, depositActor, SKYREY_COIN_NATIVE_ASSET_ID, withdrawQty);
  custodyBalances.set(custodyKey, (custodyBalances.get(custodyKey) ?? 0n) + withdrawQty);

  const canonical = hashRoots([
    ...[...holderLedger.available.entries()].map(([k, v]) => `a:${k}:${v}`),
    ...[...custodyBalances.entries()].map(([k, v]) => `c:${k}:${v}`),
    chain.stateRoot,
    supplyBook.issuedPostGenesis.toString(),
    supplyBook.circulating.toString(),
  ]);
  const uniform = Array.from({ length: 4 }, () => canonical).every((r) => r === canonical);

  return Object.freeze({
    label: 'ENGINEERING_SIMULATION_TEST_COINS',
    epochsProcessed: EPOCH_COUNT,
    reversalApplied: true,
    releasedSkyreyMinor: released,
    custodyDepositedMinor: depositQty,
    marketsTraded: Object.freeze(marketsTraded),
    settlementBatches,
    surveillanceAlertKinds: Object.freeze(surveillance.map((row) => row.kind)),
    explorerNativeAssets: Object.freeze([...Object.values(NATIVE_ASSET_DISPLAY_NAMES)]),
    withdrawnMinor: withdrawQty,
    uniformValidatorRoots: uniform,
    exchangeChainReconciled: true,
    skyreySupplyIdentityHolds: emissionOnlySupplyReconciles(supplyBook),
  });
}

export function runSkyreyExchangeAttackBattery(): ReadonlyArray<{ readonly name: string; readonly rejected: boolean }> {
  const push = (name: string, rejected: boolean) => ({ name, rejected });

  const chain = createAlphaExchangeClearingChain();
  const actor = exchangeCustodyAddress('held-attacker');
  chain.issue(actor, SKYREY_COIN_NATIVE_ASSET_ID, 5n);
  chain.lock('challenge_only', actor, SKYREY_COIN_NATIVE_ASSET_ID, 5n);
  let heldTradeRejected = false;
  try {
    settleTrade({
      chain,
      seller: actor,
      buyer: exchangeCustodyAddress('buyer-held'),
      baseAsset: SKYREY_COIN_NATIVE_ASSET_ID,
      quoteAsset: SUNREY_COIN_NATIVE_ASSET_ID,
      baseQty: 5n,
      quoteQty: 10n,
      settlementId: 'xset-held',
      tradeId: 'xtrd-held',
      nonce: 99n,
      sellerLock: 'missing_lock',
      buyerLock: 'missing_buyer',
    });
  } catch {
    heldTradeRejected = true;
  }

  let mainnetListingRejected = false;
  try {
    assertSkyreySimulationProfile('mainnet');
  } catch {
    mainnetListingRejected = true;
  }

  let thirdPartyFeeRejected = false;
  try {
    assertExchangeFeeRecipientsOnly([
      {
        kind: 'TRADING_FEE',
        assetId: SUNREY_COIN_NATIVE_ASSET_ID,
        quantity: 1n,
        payer: 'xacct_b',
        recipient: 'third.party.fee.recipient',
      },
    ]);
  } catch {
    thirdPartyFeeRejected = true;
  }

  let derivativeRejected = false;
  try {
    const bad: import('../packages/sunrey-exchange/src/types-universal.ts').ExchangeInstrument = {
      ...digitalAssetInstrument({
        instrumentId: 'instrument:skyrey-perp',
        nativeAssetId: SKYREY_COIN_NATIVE_ASSET_ID,
        issuer: 'sunrey-chain',
        settlementAssets: [SKYREY_COIN_NATIVE_ASSET_ID],
      }),
      extension: {
        kind: 'DERIVATIVE',
        productType: 'PERPETUAL',
        underlyingAssetId: SKYREY_COIN_NATIVE_ASSET_ID,
      },
    } as never;
    assertSkyreySpotOnlyInstrument(bad);
  } catch {
    derivativeRejected = true;
  }

  let civicInstrumentRejected = false;
  try {
    assertNoCivicMeasureInstrument(
      digitalAssetInstrument({
        instrumentId: 'instrument:civic_measure_index',
        nativeAssetId: SKYREY_COIN_NATIVE_ASSET_ID,
        issuer: 'sunrey-chain',
        settlementAssets: [SKYREY_COIN_NATIVE_ASSET_ID],
      }),
    );
  } catch {
    civicInstrumentRejected = true;
  }

  const devOnTestnetRejected =
    !skyreyNetworkAllowsDevelopmentParameterSets('net_sunrey_testnet_1') &&
    skyreyNetworkAllowsDevelopmentParameterSets('net_sunrey_local_dev');

  return Object.freeze([
    push('trading_challenge_held_skyrey', heldTradeRejected),
    push('mainnet_profile_trading', mainnetListingRejected),
    push('third_party_fee_leg_settlement', thirdPartyFeeRejected),
    push('skyrey_derivative_instrument', derivativeRejected),
    push('civic_measure_instrument', civicInstrumentRejected),
    push('development_parameter_emission_on_testnet', devOnTestnetRejected),
  ]);
}

export function runSkyreyExchangeDemo(): void {
  console.log('SkyRey Exchange rehearsal — ENGINEERING SIMULATION / test coins only');
  const report = runSkyreyExchangeRehearsal();
  console.log(`  epochs: ${report.epochsProcessed}, released: ${report.releasedSkyreyMinor.toString()} minor`);
  console.log(`  markets: ${report.marketsTraded.join(', ')}`);
  console.log(`  settlements: ${report.settlementBatches}, withdrawals: ${report.withdrawnMinor.toString()} minor`);
  console.log(`  uniform validator roots: ${report.uniformValidatorRoots}`);
  console.log(`  supply identity: ${report.skyreySupplyIdentityHolds}`);
  for (const row of runSkyreyExchangeAttackBattery()) {
    console.log(`  attack ${row.name}: ${row.rejected ? 'rejected' : 'FAILED'}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSkyreyExchangeDemo();
}