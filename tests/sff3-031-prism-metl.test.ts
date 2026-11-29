import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PRISM_METL_CAPABILITY,
  PRISM_METL_POSTURE,
  buildHeliosMetlAdvisory,
  createPrismMetlService,
  createSimulationHeliosMetlPort,
  fixtureOffer,
  fixturePaymentIntent,
  InMemoryMerchantRegistryStore,
  METL_FIXTURE_MERCHANT_ACCOMMODATION,
  METL_FIXTURE_NOW,
  runPrismMetlScenarioSuite,
} from '../packages/payments/src/prism-merchant-economic-translation/index.ts';

describe('SFF3-031 — PRISM Merchant Economic Translation Layer', () => {
  it('keeps simulation posture and Access V1 economics', () => {
    assert.equal(PRISM_METL_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_METL_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_METL_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(PRISM_METL_CAPABILITY.mayEnterNativeExchangeState, false);
    assert.equal(PRISM_METL_POSTURE.tokenConversionContributionAtLaunch, 0n);
    assert.equal(PRISM_METL_POSTURE.accessV1EconomicsUnchanged, true);
  });

  it('scenario suite A–J passes', () => {
    const results = runPrismMetlScenarioSuite();
    assert.equal(results.length, 10);
    for (const row of results) {
      assert.equal(row.passed, true, `${row.scenarioId}: ${row.detail}`);
    }
  });

  it('Helios does not authorize purchases', () => {
    const registry = new InMemoryMerchantRegistryStore();
    registry.registerMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION);
    registry.registerOffer(fixtureOffer());
    const port = createSimulationHeliosMetlPort(registry);
    const advisory = buildHeliosMetlAdvisory({
      port,
      merchants: [METL_FIXTURE_MERCHANT_ACCOMMODATION],
      offers: [fixtureOffer()],
      routes: ['rail:sim:gbp-domestic', 'rail:EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER:sim'],
      amountMinor: 18_500n,
      currency: 'GBP',
      entitlementRef: 'entitlement:sim:lodging-pass',
    });
    assert.equal(advisory.mayAuthorizePurchase, false);
  });

  it('verified delivery gates conditional settlement release', () => {
    const registry = new InMemoryMerchantRegistryStore();
    registry.registerMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION);
    registry.registerOffer(fixtureOffer());
    const service = createPrismMetlService(registry);
    const composed = service.composeFunding({
      intent: fixturePaymentIntent(),
      availableCustomerFiatMinor: 50_000n,
      accessEntitlementFundedMinor: 0n,
      corporateTreasuryMinor: 0n,
      srSaleProceedsMinor: 0n,
      mrSaleProceedsMinor: 0n,
      externalFiatFundingMinor: 0n,
      priorEntitlementConsumptions: new Set(),
    });
    assert.equal(composed.ok, true);
    if (!composed.ok) {
      return;
    }
    const authorized = service.authorizePurchase(composed.intent, composed.composition);
    assert.equal(authorized.ok, true);
    const blocked = service.settleMerchant({
      intent: authorized.ok ? authorized.intent : composed.intent,
      composition: composed.composition,
      now: METL_FIXTURE_NOW,
      deliveryVerified: false,
      deliveryEvidenceRefs: Object.freeze([]),
    });
    assert.equal(blocked.ok, false);
    service.recordFulfillment({
      paymentIntentId: composed.intent.paymentIntentId,
      kind: 'BOOKING_CONFIRMED',
      evidenceRef: 'evidence:booking:verified',
      verified: true,
      merchantAssertionOnly: false,
      now: METL_FIXTURE_NOW,
    });
    const released = service.settleMerchant({
      intent: authorized.ok ? authorized.intent : composed.intent,
      composition: composed.composition,
      now: METL_FIXTURE_NOW,
      deliveryVerified: true,
      deliveryEvidenceRefs: Object.freeze(['evidence:booking:verified']),
    });
    assert.equal(released.ok, true);
  });
});