import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';

import type { CurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';

import { evaluateExternalSettlementPerimeter } from './perimeter.ts';
import {
  approvedSettlementInstrumentRegistry,
  findApprovedInstrument,
  rejectTickerOnlyLookup,
} from './instrument-config.ts';
import {
  recordStablecoinRiskSignal,
  resetStablecoinRiskSignalsForTests,
  evaluateInstrumentRiskRestrictions,
} from './risk-monitor.ts';
import { StablecoinSettlementWebhookStore } from './webhooks.ts';
import { createExternalStablecoinSettlementRuntime } from './runtime.ts';
import { ExternalFundingCoordinator } from './funding-coordinator.ts';
import { StablecoinSettlementProviderSimulator } from './simulator.ts';
import { snapshotExternalSettlementDashboard } from './monitoring-dashboard.ts';
import { EXTERNAL_FUNDING_LIFECYCLE_STAGES, EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY } from './types.ts';

const now = () => asUtcInstant(new Date().toISOString());

function simulatorFromRuntime(
  runtime: NonNullable<ReturnType<typeof createExternalStablecoinSettlementRuntime>>,
): StablecoinSettlementProviderSimulator {
  return runtime.adapter as StablecoinSettlementProviderSimulator;
}

describe('SFF3-021 external stablecoin settlement framework', () => {
  beforeEach(() => {
    resetStablecoinRiskSignalsForTests();
  });

  it('keeps simulation posture and bounded lifecycle vocabulary', () => {
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.environment, 'simulation');
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.mayPostLedger, false);
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.mayMintNative, false);
    assert.equal(EXTERNAL_FUNDING_LIFECYCLE_STAGES.length, 15);
  });

  it('rejects ticker-only instrument identification', () => {
    const rejected = rejectTickerOnlyLookup('USDC');
    assert.equal(rejected.accepted, false);
    assert.equal(rejected.reason, 'TICKER_ONLY_FORBIDDEN');
    const registry = approvedSettlementInstrumentRegistry();
    assert.equal(findApprovedInstrument(registry, 'USDC'), undefined);
  });

  it('blocks perimeter violations for native asset paths', () => {
    for (const action of [
      'HOLD_IN_NATIVE_WALLET',
      'LIST_ON_EXCHANGE',
      'WRAP_ON_CHAIN',
      'MINT_SR_MR',
    ] as const) {
      const result = evaluateExternalSettlementPerimeter({ action });
      assert.equal(result.allowed, false);
    }
  });

  it('simulates USD stablecoin funding through provider-authenticated path', async () => {
    const runtime = createExternalStablecoinSettlementRuntime();
    assert.ok(runtime);
    const registry = approvedSettlementInstrumentRegistry();
    const usdInstrument = registry.find((row) => row.tokenDenomination === 'USD' && row.issuerIdentity.includes('circle'))!;
    const coordinator = new ExternalFundingCoordinator(runtime!.adapter, now);
    coordinator.createFunding({
      fundingId: 'fund_usd_1',
      principalRef: 'cust-100',
      instrumentKey: usdInstrument.instrumentKey,
      fiatCurrency: 'USD' as CurrencyCode,
      idempotencyKey: 'idem_1',
    });
    const result = await coordinator.processBlockchainObservation({
      fundingId: 'fund_usd_1',
      externalTransactionRef: '0xext_tx_usd',
      externalAmountMinor: 500_000000n,
      blockOrSequence: 'sim-block-99',
      idempotencyKey: 'idem_1',
    });
    assert.equal(result.credited, true);
    assert.equal(result.eligibleFiatFunding, true);
    assert.equal(result.funding.lifecycleStage, 'CREDITED');
    assert.ok(result.funding.confirmedFiatMinor);
    assert.equal(result.funding.providerAuthenticated, true);
  });

  it('does not credit on blockchain observation without provider authentication', async () => {
    const runtime = createExternalStablecoinSettlementRuntime();
    const registry = approvedSettlementInstrumentRegistry();
    const usdInstrument = registry[0]!;
    simulatorFromRuntime(runtime!).setStablecoinBehavior('EXTERNAL_TX_FAILURE');
    const coordinator = new ExternalFundingCoordinator(runtime!.adapter, now);
    coordinator.createFunding({
      fundingId: 'fund_obs_only',
      principalRef: 'cust-101',
      instrumentKey: usdInstrument.instrumentKey,
      fiatCurrency: 'USD' as CurrencyCode,
      idempotencyKey: 'idem_obs',
    });
    const result = await coordinator.processBlockchainObservation({
      fundingId: 'fund_obs_only',
      externalTransactionRef: '0xchain_only',
      externalAmountMinor: 100_000000n,
      blockOrSequence: 'sim-block-1',
      idempotencyKey: 'idem_obs',
    });
    assert.equal(result.credited, false);
    assert.equal('code' in result && result.code, 'BLOCKCHAIN_OBSERVATION_ONLY');
  });

  it('prevents duplicate credits from duplicate provider notifications', async () => {
    const runtime = createExternalStablecoinSettlementRuntime();
    simulatorFromRuntime(runtime!).setStablecoinBehavior('DUPLICATE_NOTIFICATION');
    const registry = approvedSettlementInstrumentRegistry();
    const usdInstrument = registry[0]!;
    const coordinator = new ExternalFundingCoordinator(runtime!.adapter, now);
    coordinator.createFunding({
      fundingId: 'fund_dup',
      principalRef: 'cust-dup',
      instrumentKey: usdInstrument.instrumentKey,
      fiatCurrency: 'USD' as CurrencyCode,
      idempotencyKey: 'idem_dup',
    });
    const first = await coordinator.processBlockchainObservation({
      fundingId: 'fund_dup',
      externalTransactionRef: '0xdup_tx',
      externalAmountMinor: 200_000000n,
      blockOrSequence: 'sim-block-dup',
      idempotencyKey: 'idem_dup',
    });
    const second = await coordinator.processBlockchainObservation({
      fundingId: 'fund_dup',
      externalTransactionRef: '0xdup_tx',
      externalAmountMinor: 200_000000n,
      blockOrSequence: 'sim-block-dup',
      idempotencyKey: 'idem_dup',
    });
    assert.equal(first.credited, true);
    assert.equal(second.duplicate, true);
    assert.equal(second.funding.fundingId, first.funding.fundingId);
  });

  it('rejects unsupported external contracts', async () => {
    const runtime = createExternalStablecoinSettlementRuntime();
    simulatorFromRuntime(runtime!).setStablecoinBehavior('WRONG_CONTRACT');
    const registry = approvedSettlementInstrumentRegistry();
    const usdInstrument = registry[0]!;
    const coordinator = new ExternalFundingCoordinator(runtime!.adapter, now);
    coordinator.createFunding({
      fundingId: 'fund_wrong',
      principalRef: 'cust-wrong',
      instrumentKey: usdInstrument.instrumentKey,
      fiatCurrency: 'USD' as CurrencyCode,
      idempotencyKey: 'idem_wrong',
    });
    const result = await coordinator.processBlockchainObservation({
      fundingId: 'fund_wrong',
      externalTransactionRef: '0xwrong',
      externalAmountMinor: 50_000000n,
      blockOrSequence: 'sim-block-wrong',
      idempotencyKey: 'idem_wrong',
    });
    assert.equal(result.credited, false);
    assert.equal('code' in result && result.code, 'BLOCKCHAIN_OBSERVATION_ONLY');
  });

  it('applies depeg risk restrictions', () => {
    const instrument = approvedSettlementInstrumentRegistry()[0]!;
    recordStablecoinRiskSignal({
      signalId: 'sig_depeg',
      kind: 'DEPEG_EVENT',
      instrumentKey: instrument.instrumentKey,
      providerId: instrument.supportedProviderId,
      severity: 'BLOCK_ALL',
      observedAt: now(),
      detail: 'simulated depeg',
    });
    const risk = evaluateInstrumentRiskRestrictions(instrument, now());
    assert.equal(risk.restricted, true);
  });

  it('deduplicates authenticated webhooks', () => {
    const store = new StablecoinSettlementWebhookStore();
    const envelope = {
      webhookId: 'wh_1',
      providerId: 'prism-settlement-sim',
      eventType: 'FINALITY_CONFIRMED' as const,
      transactionId: 'tx_wh',
      fundingId: 'fund_wh',
      classification: 'FINALIZED' as const,
      observedAt: now(),
      correlationId: 'corr_wh',
      rawPayload: '{"event":"finality"}',
    };
    const first = store.ingest({
      signatureValid: true,
      schemaValid: true,
      timestampSkewSeconds: 0,
      idempotencyKey: 'idem_wh',
      envelope,
    });
    const second = store.ingest({
      signatureValid: true,
      schemaValid: true,
      timestampSkewSeconds: 0,
      idempotencyKey: 'idem_wh',
      envelope,
    });
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.equal(first.duplicate, false);
    }
    assert.equal(second.ok, true);
    if (second.ok) {
      assert.equal(second.duplicate, true);
    }
  });

  it('exposes operational dashboard metrics', async () => {
    const runtime = createExternalStablecoinSettlementRuntime();
    simulatorFromRuntime(runtime!).setStablecoinBehavior('EUR_STABLECOIN_SUCCESS');
    const registry = approvedSettlementInstrumentRegistry();
    const eurInstrument = registry.find((row) => row.tokenDenomination === 'EUR')!;
    const coordinator = new ExternalFundingCoordinator(runtime!.adapter, now);
    coordinator.createFunding({
      fundingId: 'fund_eur',
      principalRef: 'cust-eur',
      instrumentKey: eurInstrument.instrumentKey,
      fiatCurrency: 'EUR' as CurrencyCode,
      idempotencyKey: 'idem_eur',
    });
    await coordinator.processBlockchainObservation({
      fundingId: 'fund_eur',
      externalTransactionRef: '0xeur',
      externalAmountMinor: 300_000000n,
      blockOrSequence: 'sim-eur',
      idempotencyKey: 'idem_eur',
    });
    coordinator.reconcile('fund_eur');
    const snap = snapshotExternalSettlementDashboard({
      records: [coordinator.get('fund_eur')!],
      duplicateCreditPreventions: 0,
      providerOutages: 0,
    });
    assert.equal(snap.fundingsReconciled, 1);
  });

  it('discovers instruments and conversion quotes without live endpoints', async () => {
    const runtime = createExternalStablecoinSettlementRuntime();
    const caps = runtime!.adapter.discoverCapabilities();
    assert.ok(caps.ok);
    assert.ok(caps.value.instruments.length >= 1);
    const instrument = caps.value.instruments[0]!;
    const quote = await runtime!.adapter.requestFiatConversionQuotation({
      instrumentKey: instrument.instrumentKey,
      sourceAmount: Money.fromMinorUnits(100_000000n, 'USD'),
      destinationCurrency: 'USD' as CurrencyCode,
      indicativeOnly: false,
    });
    assert.ok(quote.ok);
  });
});