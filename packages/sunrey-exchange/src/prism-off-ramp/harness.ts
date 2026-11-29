import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { asCustomerId } from '../../../domain/src/customer.ts';
import { freezeBeneficiary } from '../../../payments/src/beneficiary.ts';
import { asBeneficiaryId, asScreeningRef } from '../../../payments/src/ids.ts';
import { OFF_RAMP_POLICY_VERSION } from '../../../payments/src/prism-native-off-ramp/constants.ts';
import { createNativeAssetOffRampRuntime, type NativeAssetOffRampRuntime } from '../../../payments/src/prism-native-off-ramp/runtime.ts';
import { createAlphaOffRampExchangePort } from './alpha-port.ts';

const NOW = asUtcInstant('2026-11-29T12:00:00.000Z');

function beneficiary(ownerId: string, suffix: string) {
  return freezeBeneficiary({
    beneficiaryId: asBeneficiaryId(`ben_${suffix}`),
    ownerId: asCustomerId(ownerId),
    kind: 'PERSON',
    destinationCountry: suffix === 'eur' ? 'DE' : 'US',
    currency: asCurrencyCode(suffix === 'eur' ? 'EUR' : 'USD'),
    legalName: 'Sim Customer',
    accountCoordinate: {
      scheme: 'IBAN',
      coordinateRef: `coord_${suffix}`,
      displayHint: '****1234',
    },
    screeningStatus: 'CLEAR',
    screeningRef: asScreeningRef(`scr_${suffix}`),
    status: 'ACTIVE',
    createdAt: NOW,
  });
}

export type OffRampHarness = NativeAssetOffRampRuntime & {
  readonly runScenarioA: () => Promise<{ readonly saleId: string; readonly withdrawalId: string }>;
  readonly runScenarioB: () => Promise<{ readonly saleId: string; readonly withdrawalId: string }>;
  readonly runScenarioC: () => Promise<{ readonly withdrawalId: string }>;
  readonly runScenarioD: () => { readonly saleId: string; readonly status: string };
  readonly runScenarioE: () => { readonly saleId: string };
  readonly runScenarioF: () => Promise<{ readonly withdrawalId: string; readonly status: string }>;
  readonly runScenarioG: () => Promise<{ readonly ok: false; readonly reason: string }>;
  readonly runScenarioH: () => { readonly secondRejected: boolean };
  readonly runScenarioI: () => { readonly ok: false; readonly reason: string };
};

export function createOffRampHarness(): OffRampHarness {
  const exchange = createAlphaOffRampExchangePort({ now: NOW });
  const runtime = createNativeAssetOffRampRuntime({ now: NOW, ports: { exchange } });
  const customerId = 'cust_offramp_a';
  const usdAccount = 'acct_offramp_a_usd';
  runtime.registerCustomer({ customerId, usdAccountId: usdAccount, sunrey: 1_000_000n, moonrey: 500_000n });
  runtime.registerBeneficiary(beneficiary(customerId, 'usd'));

  const runScenarioA = async () => {
    const intent = runtime.createSaleIntent({
      authorizedPrincipal: asCustomerId(customerId),
      sourceWalletRef: 'wallet_sr',
      nativeAssetId: 'SUNREY_COIN',
      nativeQuantity: 100_000n,
      settlementCurrency: asCurrencyCode('USD'),
      minimumFiatProceedsMinor: 1n,
      maximumFeesMinor: 10_000_000n,
      maximumSlippageBps: 500,
      policyRef: OFF_RAMP_POLICY_VERSION,
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_sale_a',
      orderKind: 'MARKET',
      limitPriceUnits: 10_000n,
      requireFullFill: false,
    });
    runtime.quoteSale(intent.saleId);
    runtime.authorizeSale(intent.saleId, 'auth_ev_a');
    runtime.reserveAndSubmitSale(intent.saleId);
    const wIntent = runtime.createWithdrawalIntent({
      authorizedPrincipal: asCustomerId(customerId),
      sourceFiatAccountRef: usdAccount,
      availableWithdrawalMinor: runtime.availableFiatProceeds(usdAccount),
      currency: asCurrencyCode('USD'),
      verifiedBeneficiaryId: asBeneficiaryId('ben_usd'),
      destinationAccountRef: 'coord_usd',
      payoutRoute: 'DOMESTIC_BANK',
      applicableFeesMinor: 100n,
      complianceEvidenceRefs: ['ev_kyc_clear'],
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_wdr_a',
      beneficiary: beneficiary(customerId, 'usd'),
    });
    runtime.quoteWithdrawal(wIntent.withdrawalId);
    runtime.authorizeWithdrawal(wIntent.withdrawalId, {
      authorizationReference: 'auth_wdr_a',
      beneficiary: beneficiary(customerId, 'usd'),
    });
    await runtime.submitWithdrawal(wIntent.withdrawalId);
    return { saleId: intent.saleId, withdrawalId: wIntent.withdrawalId };
  };

  const runScenarioB = async () => {
    const cust = 'cust_offramp_b';
    const acct = 'acct_offramp_b_usd';
    runtime.registerCustomer({ customerId: cust, usdAccountId: acct, moonrey: 200_000n });
    runtime.registerBeneficiary(beneficiary(cust, 'eur'));
    const sale = runtime.createSaleIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceWalletRef: 'wallet_mr',
      nativeAssetId: 'MOONREY_COIN',
      nativeQuantity: 50_000n,
      settlementCurrency: asCurrencyCode('USD'),
      minimumFiatProceedsMinor: 1n,
      maximumFeesMinor: 10_000_000n,
      maximumSlippageBps: 500,
      policyRef: OFF_RAMP_POLICY_VERSION,
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_sale_b',
      orderKind: 'LIMIT',
      limitPriceUnits: 10_000n,
      requireFullFill: true,
    });
    runtime.quoteSale(sale.saleId);
    runtime.authorizeSale(sale.saleId, 'auth_ev_b');
    runtime.reserveAndSubmitSale(sale.saleId);
    const wdr = runtime.createWithdrawalIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceFiatAccountRef: acct,
      availableWithdrawalMinor: runtime.availableFiatProceeds(acct),
      currency: asCurrencyCode('EUR'),
      verifiedBeneficiaryId: asBeneficiaryId('ben_eur'),
      destinationAccountRef: 'coord_eur',
      payoutRoute: 'INTERNATIONAL_BANK',
      applicableFeesMinor: 250n,
      complianceEvidenceRefs: ['ev_kyc_clear'],
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_wdr_b',
      beneficiary: beneficiary(cust, 'eur'),
    });
    runtime.quoteWithdrawal(wdr.withdrawalId);
    runtime.authorizeWithdrawal(wdr.withdrawalId, {
      authorizationReference: 'auth_wdr_b',
      beneficiary: beneficiary(cust, 'eur'),
    });
    await runtime.submitWithdrawal(wdr.withdrawalId);
    return { saleId: sale.saleId, withdrawalId: wdr.withdrawalId };
  };

  const runScenarioC = async () => {
    const wdr = runtime.createWithdrawalIntent({
      authorizedPrincipal: asCustomerId(customerId),
      sourceFiatAccountRef: usdAccount,
      availableWithdrawalMinor: 500n,
      currency: asCurrencyCode('USD'),
      verifiedBeneficiaryId: asBeneficiaryId('ben_usd'),
      destinationAccountRef: 'coord_usd',
      payoutRoute: 'EXTERNAL_STABLECOIN_FIAT_BRIDGE',
      applicableFeesMinor: 50n,
      complianceEvidenceRefs: ['ev_kyc_clear'],
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_wdr_c',
      beneficiary: beneficiary(customerId, 'usd'),
    });
    runtime.quoteWithdrawal(wdr.withdrawalId);
    runtime.authorizeWithdrawal(wdr.withdrawalId, {
      authorizationReference: 'auth_wdr_c',
      beneficiary: beneficiary(customerId, 'usd'),
    });
    await runtime.submitWithdrawal(wdr.withdrawalId);
    return { withdrawalId: wdr.withdrawalId };
  };

  const runScenarioD = () => {
    const cust = 'cust_partial';
    const acct = 'acct_partial_usd';
    runtime.registerCustomer({ customerId: cust, usdAccountId: acct, sunrey: 1_000_000n });
    const sale = runtime.createSaleIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceWalletRef: 'wallet_sr',
      nativeAssetId: 'SUNREY_COIN',
      nativeQuantity: 900_000_000n,
      settlementCurrency: asCurrencyCode('USD'),
      minimumFiatProceedsMinor: 1n,
      maximumFeesMinor: 10_000_000n,
      maximumSlippageBps: 500,
      policyRef: OFF_RAMP_POLICY_VERSION,
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_sale_d',
      orderKind: 'LIMIT',
      limitPriceUnits: 10_000n,
      requireFullFill: false,
    });
    runtime.quoteSale(sale.saleId);
    runtime.authorizeSale(sale.saleId, 'auth_ev_d');
    runtime.reserveAndSubmitSale(sale.saleId);
    return { saleId: sale.saleId, status: runtime.sales.get(sale.saleId)!.status };
  };

  const runScenarioE = () => {
    const cust = 'cust_cancel';
    const acct = 'acct_cancel_usd';
    runtime.registerCustomer({ customerId: cust, usdAccountId: acct, sunrey: 100_000n });
    const sale = runtime.createSaleIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceWalletRef: 'wallet_sr',
      nativeAssetId: 'SUNREY_COIN',
      nativeQuantity: 100_000n,
      settlementCurrency: asCurrencyCode('USD'),
      minimumFiatProceedsMinor: 1n,
      maximumFeesMinor: 10_000_000n,
      maximumSlippageBps: 500,
      policyRef: OFF_RAMP_POLICY_VERSION,
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_sale_e',
      orderKind: 'LIMIT',
      limitPriceUnits: 50_000_000n,
      requireFullFill: false,
    });
    runtime.quoteSale(sale.saleId);
    runtime.authorizeSale(sale.saleId, 'auth_ev_e');
    runtime.reserveAndSubmitSale(sale.saleId);
    runtime.cancelSaleUnfilled(sale.saleId);
    return { saleId: sale.saleId };
  };

  const runScenarioF = async () => {
    const adapter = runtime.rail.adapters.get('prism-sim-us-domestic-ach');
    if (adapter && 'setBehavior' in adapter) {
      (adapter as { setBehavior: (b: string) => void }).setBehavior('PROVIDER_OUTAGE');
    }
    const wdr = runtime.createWithdrawalIntent({
      authorizedPrincipal: asCustomerId(customerId),
      sourceFiatAccountRef: usdAccount,
      availableWithdrawalMinor: 100n,
      currency: asCurrencyCode('USD'),
      verifiedBeneficiaryId: asBeneficiaryId('ben_usd'),
      destinationAccountRef: 'coord_usd',
      payoutRoute: 'DOMESTIC_BANK',
      applicableFeesMinor: 10n,
      complianceEvidenceRefs: ['ev_kyc_clear'],
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_wdr_f',
      beneficiary: beneficiary(customerId, 'usd'),
    });
    runtime.quoteWithdrawal(wdr.withdrawalId);
    runtime.authorizeWithdrawal(wdr.withdrawalId, {
      authorizationReference: 'auth_wdr_f',
      beneficiary: beneficiary(customerId, 'usd'),
    });
    const result = await runtime.submitWithdrawal(wdr.withdrawalId);
    const status = 'ok' in result && result.ok === false ? result.reason : runtime.withdrawals.get(wdr.withdrawalId)!.status;
    if (adapter && 'setBehavior' in adapter) {
      (adapter as { setBehavior: (b: string) => void }).setBehavior('SUCCESS');
    }
    return { withdrawalId: wdr.withdrawalId, status };
  };

  const runScenarioG = async () => {
    const custG = 'cust_scenario_g';
    const acctG = 'acct_scenario_g_usd';
    runtime.registerCustomer({ customerId: custG, usdAccountId: acctG, usdMinor: 50_000n });
    runtime.registerBeneficiary(beneficiary(custG, 'usd'));
    const wdr = runtime.createWithdrawalIntent({
      authorizedPrincipal: asCustomerId(custG),
      sourceFiatAccountRef: acctG,
      availableWithdrawalMinor: 100n,
      currency: asCurrencyCode('USD'),
      verifiedBeneficiaryId: asBeneficiaryId('ben_usd'),
      destinationAccountRef: 'coord_usd',
      payoutRoute: 'DOMESTIC_BANK',
      applicableFeesMinor: 10n,
      complianceEvidenceRefs: ['ev_kyc_clear'],
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_wdr_g',
      beneficiary: beneficiary(custG, 'usd'),
    });
    const quoted = runtime.quoteWithdrawal(wdr.withdrawalId);
    if ('ok' in quoted && quoted.ok === false) {
      return { ok: false as const, reason: quoted.reason };
    }
    const tampered = freezeBeneficiary({
      ...beneficiary(custG, 'usd'),
      accountCoordinate: {
        scheme: 'IBAN',
        coordinateRef: 'coord_tampered',
        displayHint: '****9999',
      },
    });
    const auth = runtime.authorizeWithdrawal(wdr.withdrawalId, {
      authorizationReference: 'auth_wdr_g',
      beneficiary: tampered,
    });
    if ('ok' in auth) {
      return auth;
    }
    return { ok: false as const, reason: 'unexpected_success' };
  };

  const runScenarioH = () => {
    const cust = 'cust_concurrent';
    const acct = 'acct_concurrent_usd';
    runtime.registerCustomer({ customerId: cust, usdAccountId: acct, sunrey: 100_000n });
    const a = runtime.createSaleIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceWalletRef: 'wallet_sr',
      nativeAssetId: 'SUNREY_COIN',
      nativeQuantity: 100_000n,
      settlementCurrency: asCurrencyCode('USD'),
      minimumFiatProceedsMinor: 1n,
      maximumFeesMinor: 10_000_000n,
      maximumSlippageBps: 500,
      policyRef: OFF_RAMP_POLICY_VERSION,
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_sale_h1',
      orderKind: 'MARKET',
      limitPriceUnits: 10_000n,
      requireFullFill: false,
    });
    const b = runtime.createSaleIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceWalletRef: 'wallet_sr',
      nativeAssetId: 'SUNREY_COIN',
      nativeQuantity: 100_000n,
      settlementCurrency: asCurrencyCode('USD'),
      minimumFiatProceedsMinor: 1n,
      maximumFeesMinor: 10_000_000n,
      maximumSlippageBps: 500,
      policyRef: OFF_RAMP_POLICY_VERSION,
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_sale_h2',
      orderKind: 'MARKET',
      limitPriceUnits: 10_000n,
      requireFullFill: false,
    });
    runtime.quoteSale(a.saleId);
    runtime.quoteSale(b.saleId);
    runtime.authorizeSale(a.saleId, 'auth_h1');
    runtime.authorizeSale(b.saleId, 'auth_h2');
    runtime.reserveAndSubmitSale(a.saleId);
    const second = runtime.reserveAndSubmitSale(b.saleId);
    return { secondRejected: 'ok' in second && second.ok === false };
  };

  const runScenarioI = () => {
    const cust = 'cust_premature';
    const acct = 'acct_premature_usd';
    runtime.registerCustomer({ customerId: cust, usdAccountId: acct, sunrey: 0n, usdMinor: 0n });
    const wdr = runtime.createWithdrawalIntent({
      authorizedPrincipal: asCustomerId(cust),
      sourceFiatAccountRef: acct,
      availableWithdrawalMinor: 10_000n,
      currency: asCurrencyCode('USD'),
      verifiedBeneficiaryId: asBeneficiaryId('ben_usd'),
      destinationAccountRef: 'coord_usd',
      payoutRoute: 'DOMESTIC_BANK',
      applicableFeesMinor: 10n,
      complianceEvidenceRefs: ['ev_kyc_clear'],
      expiresAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
      idempotencyKey: 'idem_wdr_i',
      beneficiary: beneficiary(cust, 'usd'),
    });
    const quote = runtime.quoteWithdrawal(wdr.withdrawalId);
    return 'ok' in quote ? quote : { ok: false as const, reason: 'unexpected_quote' };
  };

  return Object.assign(runtime, {
    runScenarioA,
    runScenarioB,
    runScenarioC,
    runScenarioD,
    runScenarioE,
    runScenarioF,
    runScenarioG,
    runScenarioH,
    runScenarioI,
  }) as OffRampHarness;
}