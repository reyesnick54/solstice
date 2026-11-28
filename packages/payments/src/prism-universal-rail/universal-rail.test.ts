import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { SimulationProviderAuthenticator } from '../rail-auth.ts';
import { InMemorySecretProvider } from '../../../security/src/secrets.ts';
import {
  adapterFor,
  createPrismUniversalRailRuntime,
  executeAuthorizedPayout,
  eligibilityForRail,
  failoverRecommendation,
  providerAuthForRail,
  verifyProviderWebhook,
} from './orchestrator.ts';
import type { FinancialRailInstruction } from './types.ts';
import { SimulatedFinancialRailAdapter } from './simulated-adapter.ts';
import { findRail } from './registry.ts';
import { evaluateFundingAssetFirewall } from './asset-firewall.ts';

const NOW = asUtcInstant('2026-11-28T15:00:00.000Z');

function instruction(overrides: Partial<FinancialRailInstruction> = {}): FinancialRailInstruction {
  const currency = (overrides.currency ?? 'USD') as CurrencyCode;
  const amount = overrides.amount ?? Money.fromMinorUnits(10_000n, currency);
  return Object.freeze({
    transactionId: overrides.transactionId ?? 'tx_sim_1',
    authorizedPrincipal: 'principal_sim',
    sourceFinancialAccount: 'acct_src',
    destinationReference: 'acct_dst',
    quoteReference: null,
    reservationReference: null,
    complianceEvidenceRefs: ['KYC_TIER_1'],
    executionAuthorityId: 'ea_sim_only',
    policyRef: 'policy_sim',
    idempotencyKey: overrides.idempotencyKey ?? 'idem_1',
    correlationId: 'corr_1',
    ...overrides,
    currency: (overrides.currency ?? currency) as CurrencyCode,
    amount: overrides.amount ?? amount,
  });
}

const baseEligibility = {
  institutionId: 'inst_sim',
  jurisdiction: 'US',
  currency: 'USD',
  customerEligible: true,
  purpose: 'personal_transfer',
  providerAvailable: true,
  regulatoryCapabilityOk: true,
  liquidityOk: true,
  riskOk: true,
  amount: Money.fromMinorUnits(10_000n, 'USD'),
  fundingMethod: 'BANK_ACCOUNT' as const,
};

describe('PRISM universal financial rail (SFF3-020)', () => {
  const runtime = createPrismUniversalRailRuntime(() => NOW);

  it('exposes versioned registry with multiple rail classifications', () => {
    assert.ok(runtime.registry.rails.length >= 7);
    const domestic = findRail(runtime.registry, 'prism-sim-us-domestic-ach');
    assert.ok(domestic);
    assert.equal(domestic!.productionActivation, 'SIMULATION_ONLY');
  });

  it('scenario A: USD domestic bank funding', async () => {
    const adapter = adapterFor(runtime, 'prism-sim-us-domestic-ach') as SimulatedFinancialRailAdapter;
    const funded = await adapter.initiateAuthorizedFunding(instruction({ transactionId: 'tx_a' }));
    assert.ok(funded.ok);
    assert.equal(funded.value.classification, 'ACCEPTED');
  });

  it('scenario B: EUR international bank transfer', async () => {
    const adapter = adapterFor(runtime, 'prism-sim-eu-international') as SimulatedFinancialRailAdapter;
    const payout = await executeAuthorizedPayout(
      runtime,
      'prism-sim-eu-international',
      instruction({
        transactionId: 'tx_b',
        amount: Money.fromMinorUnits(50_000n, 'EUR'),
        currency: 'EUR' as CurrencyCode,
      }),
    );
    assert.equal(payout.ok, true);
    if (payout.ok) {
      assert.equal(payout.result.ok && payout.result.value.classification, 'FINALIZED');
    }
  });

  it('scenario C: card funding provisional finality', async () => {
    const adapter = adapterFor(runtime, 'prism-sim-card-funding') as SimulatedFinancialRailAdapter;
    adapter.setBehavior('CARD_REVERSIBLE');
    const fund = await adapter.initiateAuthorizedFunding(
      instruction({ transactionId: 'tx_c', idempotencyKey: 'idem_c' }),
    );
    assert.ok(fund.ok);
    assert.equal(fund.value.classification, 'FUNDING_PENDING');
    const status = await adapter.retrieveTransactionStatus('tx_c');
    assert.ok(status.ok);
    assert.equal(status.value.classification, 'PROVISIONALLY_SETTLED');
    assert.equal(adapter.getCapabilities().rail.finality.fundingReversible, true);
  });

  it('scenario D: USD-to-EUR executable FX quote', async () => {
    const adapter = adapterFor(runtime, 'prism-sim-fx') as SimulatedFinancialRailAdapter;
    adapter.setBehavior('FX_EXECUTABLE');
    const quote = await adapter.requestQuotation({
      railId: 'prism-sim-fx',
      sourceAmount: Money.fromMinorUnits(100_00n, 'USD'),
      destinationCurrency: 'EUR',
      indicativeOnly: false,
    });
    assert.ok(quote.ok);
    assert.equal(quote.value.classification, 'EXECUTABLE');
    assert.ok(quote.value.guaranteedDestinationAmount);
  });

  it('scenario E: external stablecoin provider reports fiat FINALIZED without native mint', async () => {
    const adapter = adapterFor(runtime, 'prism-sim-stablecoin-fiat-bridge') as SimulatedFinancialRailAdapter;
    adapter.setBehavior('STABLECOIN_FIAT_CONFIRMED');
    const firewall = evaluateFundingAssetFirewall({
      fundingMethod: 'STABLECOIN_PROVIDER',
      providerIdentity: 'prism-settlement-sim',
    });
    assert.equal(firewall.allowed, true);
    const fund = await adapter.initiateAuthorizedFunding(instruction({ transactionId: 'tx_e' }));
    assert.ok(fund.ok);
    assert.equal(fund.value.classification, 'FINALIZED');
    const evidence = await adapter.retrieveFinalityEvidence('tx_e');
    assert.ok(evidence.ok);
    assert.equal(evidence.value.ledgerAuthority, false);
  });

  it('scenario F: merchant payout', async () => {
    const result = await executeAuthorizedPayout(
      runtime,
      'prism-sim-merchant-payout',
      instruction({
        transactionId: 'tx_f',
        currency: 'AED' as CurrencyCode,
        amount: Money.fromMinorUnits(1000n, 'AED'),
      }),
    );
    assert.equal(result.ok, true);
  });

  it('scenario G: timeout then query resolves without duplicate idempotency', async () => {
    const adapter = adapterFor(runtime, 'prism-sim-us-domestic-ach') as SimulatedFinancialRailAdapter;
    adapter.setBehavior('TIMEOUT_AFTER_SUBMIT');
    const first = await adapter.initiateAuthorizedFunding(
      instruction({ transactionId: 'tx_g', idempotencyKey: 'idem_g' }),
    );
    assert.ok(first.ok);
    assert.equal(first.value.classification, 'UNKNOWN');
    const second = await adapter.initiateAuthorizedFunding(
      instruction({ transactionId: 'tx_g', idempotencyKey: 'idem_g' }),
    );
    assert.ok(second.ok);
    assert.equal(second.value.classification, 'UNKNOWN');
    const resolved = await adapter.retrieveTransactionStatus('tx_g');
    assert.ok(resolved.ok);
    assert.equal(resolved.value.classification, 'FINALIZED');
  });

  it('scenario H: outage yields failover recommendation', () => {
    const primary = adapterFor(runtime, 'prism-sim-us-domestic-ach') as SimulatedFinancialRailAdapter;
    primary.setBehavior('PROVIDER_OUTAGE');
    const alt = failoverRecommendation(runtime, { ...baseEligibility, failedRailId: 'prism-sim-us-domestic-ach' });
    assert.ok(alt);
    assert.equal(alt!.railId, 'prism-sim-outage-backup');
  });

  it('scenario I: unsupported crypto funding rejected by asset firewall', () => {
    const blocked = evaluateFundingAssetFirewall({
      fundingMethod: 'WALLET',
      declaredAssetSymbol: 'BTC',
    });
    assert.equal(blocked.allowed, false);
    const decision = eligibilityForRail('prism-sim-us-domestic-ach', {
      ...baseEligibility,
      fundingMethod: 'WALLET',
      declaredAssetSymbol: 'BTC',
    }, runtime);
    assert.equal(decision.eligible, false);
  });

  it('verifies webhook signatures without plaintext credentials', () => {
    const config = providerAuthForRail('PRISM_SIM_US_DOMESTIC');
    assert.equal(config.credentialRef, null);
    const auth = new SimulationProviderAuthenticator(new InMemorySecretProvider('simulation'));
    const payload = '{"event":"settled"}';
    const sig = auth.signWebhook(config, payload);
    assert.equal(verifyProviderWebhook(auth, config, payload, sig), true);
  });

  it('durably ingests provider events with idempotency', () => {
    const ingest = runtime.events.ingest({
      authenticated: true,
      schemaValid: true,
      timestampSkewSeconds: 0,
      idempotencyKey: 'evt_1',
      envelope: {
        eventId: 'e1',
        providerId: 'PRISM_SIM_US_DOMESTIC',
        transactionId: 'tx_a',
        classification: 'FINALIZED',
        observedAt: NOW,
        correlationId: 'corr',
        sequence: 1,
        rawPayload: '{}',
      },
    });
    assert.equal(ingest.ok, true);
    const dup = runtime.events.ingest({
      authenticated: true,
      schemaValid: true,
      timestampSkewSeconds: 0,
      idempotencyKey: 'evt_1',
      envelope: {
        eventId: 'e1',
        providerId: 'PRISM_SIM_US_DOMESTIC',
        transactionId: 'tx_a',
        classification: 'FINALIZED',
        observedAt: NOW,
        correlationId: 'corr',
        sequence: 1,
        rawPayload: '{}',
      },
    });
    assert.equal(dup.ok && dup.duplicate, true);
  });
});