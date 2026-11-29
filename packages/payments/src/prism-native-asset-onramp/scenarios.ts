import { asUtcInstant } from '../../../domain/src/time.ts';
import { createSimulatedOnRampExchangePort } from './exchange-port.ts';
import { createNativeOnRampOrchestrator, type NativeOnRampOrchestrator } from './orchestrator.ts';

const NOW = asUtcInstant('2026-11-28T12:00:00.000Z');

export type ScenarioResult = {
  readonly scenario: string;
  readonly ok: boolean;
  readonly detail: string;
};

function fundAndCredit(
  orch: NativeOnRampOrchestrator,
  customerId: string,
  path: Parameters<NativeOnRampOrchestrator['requestFunding']>[0]['path'],
  currency: string,
  minor: bigint,
  key: string,
) {
  const funding = orch.requestFunding({
    customerId,
    path,
    currency,
    amountMinor: minor,
    idempotencyKey: key,
    now: NOW,
  });
  if ('code' in funding) throw new Error(funding.code);
  for (const event of ['ISSUE_INSTRUCTIONS', 'DETECT_FUNDS', 'COMPLIANCE_CLEARED', 'FINALITY_CONFIRMED', 'CREDIT_FIAT'] as const) {
    orch.advanceFunding(funding.fundingId, event, NOW);
  }
  return funding.fundingId;
}

export function runOnRampSimulationScenarios(): readonly ScenarioResult[] {
  const results: ScenarioResult[] = [];

  const orchA = createNativeOnRampOrchestrator();
  const fundA = fundAndCredit(orchA, 'cust_a', 'DOMESTIC_BANK_TRANSFER', 'USD', 10_000n, 'idem_fund_a_usd_sr');
  const purA = orchA.createPurchaseIntent({
    customerId: 'cust_a',
    fundingSource: 'DOMESTIC_BANK_TRANSFER',
    currency: 'USD',
    amountMinor: 5_000n,
    targetNativeAsset: 'SUNREY',
    walletRef: 'wallet_a',
    idempotencyKey: 'idem_pur_a_sr',
    now: NOW,
    fundingId: fundA,
  });
  if ('code' in purA) throw new Error(purA.code);
  orchA.requestPurchaseQuote(purA.purchaseId, NOW);
  orchA.authorizePurchase(purA.purchaseId, {
    authorizationRef: 'auth_a',
    authorizedAt: NOW,
    expiresAt: asUtcInstant('2026-11-28T13:00:00.000Z'),
  });
  const doneA = orchA.confirmPurchase(purA.purchaseId, NOW, 'idem_confirm_a');
  results.push({
    scenario: 'A',
    ok: !('code' in doneA) && doneA.userState === 'COMPLETED' && doneA.mintsNative === false,
    detail: 'USD funding then SR purchase',
  });

  const orchB = createNativeOnRampOrchestrator();
  const fundB = fundAndCredit(orchB, 'cust_b', 'INTERNATIONAL_BANK_TRANSFER', 'EUR', 8_000n, 'idem_fund_b_eur_mr');
  const purB = orchB.createPurchaseIntent({
    customerId: 'cust_b',
    fundingSource: 'INTERNATIONAL_BANK_TRANSFER',
    currency: 'EUR',
    amountMinor: 4_000n,
    targetNativeAsset: 'MOONREY',
    walletRef: 'wallet_b',
    idempotencyKey: 'idem_pur_b_mr',
    now: NOW,
    fundingId: fundB,
  });
  if ('code' in purB) throw new Error(purB.code);
  orchB.requestPurchaseQuote(purB.purchaseId, NOW);
  orchB.authorizePurchase(purB.purchaseId, {
    authorizationRef: 'auth_b',
    authorizedAt: NOW,
    expiresAt: asUtcInstant('2026-11-28T13:00:00.000Z'),
  });
  const doneB = orchB.confirmPurchase(purB.purchaseId, NOW, 'idem_confirm_b');
  results.push({
    scenario: 'B',
    ok: !('code' in doneB) && doneB.targetNativeAsset === 'MOONREY',
    detail: 'EUR funding then MR purchase',
  });

  const orchC = createNativeOnRampOrchestrator();
  const fundC = fundAndCredit(orchC, 'cust_c', 'EXTERNAL_STABLECOIN_SETTLEMENT', 'USD', 12_000n, 'idem_fund_c_stable');
  results.push({
    scenario: 'C',
    ok: Boolean(orchC.getFunding(fundC)?.state === 'FIAT_CREDITED'),
    detail: 'Stablecoin funding converted to fiat before purchase',
  });

  const orchD = createNativeOnRampOrchestrator();
  const fundD = orchD.requestFunding({
    customerId: 'cust_d',
    path: 'CARD_FUNDING',
    currency: 'USD',
    amountMinor: 3_000n,
    idempotencyKey: 'idem_fund_d_card',
    now: NOW,
  });
  if ('code' in fundD) throw new Error(fundD.code);
  orchD.advanceFunding(fundD.fundingId, 'ISSUE_INSTRUCTIONS', NOW);
  orchD.advanceFunding(fundD.fundingId, 'DETECT_FUNDS', NOW);
  orchD.advanceFunding(fundD.fundingId, 'COMPLIANCE_CLEARED', NOW);
  orchD.advanceFunding(fundD.fundingId, 'FINALITY_CONFIRMED', NOW);
  orchD.advanceFunding(fundD.fundingId, 'CREDIT_FIAT', NOW);
  const purD = orchD.createPurchaseIntent({
    customerId: 'cust_d',
    fundingSource: 'CARD_FUNDING',
    currency: 'USD',
    amountMinor: 2_000n,
    targetNativeAsset: 'SUNREY',
    walletRef: 'wallet_d',
    idempotencyKey: 'idem_pur_d_card',
    now: NOW,
    fundingId: fundD.fundingId,
  });
  if ('code' in purD) throw new Error(purD.code);
  orchD.requestPurchaseQuote(purD.purchaseId, NOW);
  const blocked = orchD.authorizePurchase(purD.purchaseId, {
    authorizationRef: 'auth_d',
    authorizedAt: NOW,
    expiresAt: asUtcInstant('2026-11-28T13:00:00.000Z'),
  });
  results.push({
    scenario: 'D',
    ok: 'code' in blocked && blocked.code === 'REVERSAL_RISK_NOT_ACCEPTED',
    detail: 'Card funding blocks delivery without reversal risk acceptance',
  });

  const orchE = createNativeOnRampOrchestrator({
    exchange: createSimulatedOnRampExchangePort({ defaultLiquidityNative: 1_000_000n, quoteTtlSeconds: 1 }),
  });
  const fundE = fundAndCredit(orchE, 'cust_e', 'DOMESTIC_BANK_TRANSFER', 'USD', 5_000n, 'idem_fund_e');
  const purE = orchE.createPurchaseIntent({
    customerId: 'cust_e',
    fundingSource: 'DOMESTIC_BANK_TRANSFER',
    currency: 'USD',
    amountMinor: 3_000n,
    targetNativeAsset: 'SUNREY',
    walletRef: 'wallet_e',
    idempotencyKey: 'idem_pur_e',
    now: NOW,
    fundingId: fundE,
  });
  if ('code' in purE) throw new Error(purE.code);
  orchE.requestPurchaseQuote(purE.purchaseId, NOW);
  const later = asUtcInstant('2026-11-28T12:05:00.000Z');
  const expired = orchE.authorizePurchase(purE.purchaseId, {
    authorizationRef: 'auth_e',
    authorizedAt: later,
    expiresAt: asUtcInstant('2026-11-28T13:00:00.000Z'),
  });
  results.push({
    scenario: 'E',
    ok: !('code' in expired) && expired.userState === 'EXPIRED',
    detail: 'Quote expires after fiat funding',
  });

  const orchF = createNativeOnRampOrchestrator({
    exchange: createSimulatedOnRampExchangePort({
      defaultLiquidityNative: 1_000_000n,
      partialFillNumerator: 1n,
      partialFillDenominator: 2n,
    }),
  });
  const fundF = fundAndCredit(orchF, 'cust_f', 'DOMESTIC_BANK_TRANSFER', 'USD', 6_000n, 'idem_fund_f');
  const purF = orchF.createPurchaseIntent({
    customerId: 'cust_f',
    fundingSource: 'DOMESTIC_BANK_TRANSFER',
    currency: 'USD',
    amountMinor: 4_000n,
    targetNativeAsset: 'SUNREY',
    walletRef: 'wallet_f',
    idempotencyKey: 'idem_pur_f',
    now: NOW,
    fundingId: fundF,
  });
  if ('code' in purF) throw new Error(purF.code);
  orchF.requestPurchaseQuote(purF.purchaseId, NOW);
  orchF.authorizePurchase(purF.purchaseId, {
    authorizationRef: 'auth_f',
    authorizedAt: NOW,
    expiresAt: asUtcInstant('2026-11-28T13:00:00.000Z'),
  });
  const partial = orchF.confirmPurchase(purF.purchaseId, NOW, 'idem_confirm_f');
  results.push({
    scenario: 'F',
    ok: !('code' in partial) && partial.userState === 'PARTIALLY_FILLED',
    detail: 'Partial native asset fill',
  });

  const orchG = createNativeOnRampOrchestrator({
    exchange: createSimulatedOnRampExchangePort({ rejectInsufficientLiquidity: true }),
  });
  const fundG = fundAndCredit(orchG, 'cust_g', 'DOMESTIC_BANK_TRANSFER', 'USD', 6_000n, 'idem_fund_g');
  const purG = orchG.createPurchaseIntent({
    customerId: 'cust_g',
    fundingSource: 'DOMESTIC_BANK_TRANSFER',
    currency: 'USD',
    amountMinor: 4_000n,
    targetNativeAsset: 'MOONREY',
    walletRef: 'wallet_g',
    idempotencyKey: 'idem_pur_g',
    now: NOW,
    fundingId: fundG,
  });
  if ('code' in purG) throw new Error(purG.code);
  const quoted = orchG.requestPurchaseQuote(purG.purchaseId, NOW);
  results.push({
    scenario: 'G',
    ok: !('code' in quoted) && quoted.userState === 'REJECTED',
    detail: 'Insufficient market liquidity',
  });

  const orchH = createNativeOnRampOrchestrator();
  const blockedAsset = orchH.createPurchaseIntent({
    customerId: 'cust_h',
    fundingSource: 'FIAT_ACCOUNT_BALANCE',
    currency: 'USD',
    amountMinor: 1_000n,
    targetNativeAsset: 'BTC',
    walletRef: 'wallet_h',
    idempotencyKey: 'idem_pur_h_btc',
    now: NOW,
  });
  results.push({
    scenario: 'H',
    ok: 'code' in blockedAsset && blockedAsset.code === 'PROHIBITED_NATIVE_ASSET',
    detail: 'Unauthorized BTC purchase rejected',
  });

  const orchI = createNativeOnRampOrchestrator();
  const key = 'idem_fund_i_replay';
  const first = orchI.requestFunding({
    customerId: 'cust_i',
    path: 'DOMESTIC_BANK_TRANSFER',
    currency: 'USD',
    amountMinor: 1_000n,
    idempotencyKey: key,
    now: NOW,
  });
  const replay = orchI.requestFunding({
    customerId: 'cust_i',
    path: 'DOMESTIC_BANK_TRANSFER',
    currency: 'USD',
    amountMinor: 1_000n,
    idempotencyKey: key,
    now: NOW,
  });
  results.push({
    scenario: 'I',
    ok: !('code' in first) && !('code' in replay) && orchI.getFunding(first.fundingId)?.fundingId === orchI.getFunding(replay.fundingId)?.fundingId,
    detail: 'External funding confirmation replay deduplicated',
  });

  return Object.freeze(results);
}