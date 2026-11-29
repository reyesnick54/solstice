import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { selectOptimalCapacityAllocation } from './allocation.ts';
import { NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY } from './capability.ts';
import { bindCommercialAgreement } from './commercial-agreement.ts';
import { createProductiveCapacityDiscoveryEngine } from './discovery-engine.ts';
import { buildCapacityDashboardSnapshot } from './dashboard.ts';
import { createEconomicCapacityEvaluationEngine } from './evaluation-engine.ts';
import { fixtureGpuOffer, FIXTURE_NOW, FIXTURE_SECRET } from './fixtures.ts';
import { createNexusAgentNegotiationEngine } from './negotiation.ts';
import { offersComparable, normalizeOfferForComparison } from './normalization.ts';
import { InMemoryPegClaimPort } from './peg-claims.ts';
import { buildCapacityPeiTermsDigest } from './pei-binding.ts';
import { InMemoryPrismFundingReservationPort } from './prism-funding-port.ts';
import { SimulatedProviderConfirmationPort } from './ports.ts';
import { ProductiveCapacityReservationStore } from './reservation-store.ts';
import { ProductiveCapacityReservationEngine } from './reservation-engine.ts';
import { runProductiveCapacitySimulationScenarios } from './simulations.ts';

function engine() {
  const discovery = createProductiveCapacityDiscoveryEngine();
  const store = new ProductiveCapacityReservationStore();
  const providerConfirmation = new SimulatedProviderConfirmationPort();
  const pegClaims = new InMemoryPegClaimPort();
  const reservationEngine = new ProductiveCapacityReservationEngine({
    discovery,
    store,
    providerConfirmation,
    mandate: {
      mandateActive: (mandateRef, principalRef) =>
        mandateRef !== 'mandate:denied' && principalRef !== 'principal:unauthorized',
    },
    pegClaims,
    signingSecretUtf8: FIXTURE_SECRET,
  });
  return { discovery, store, providerConfirmation, pegClaims, reservationEngine };
}

describe('SFF3-046 NEXUS productive capacity discovery and reservation', () => {
  it('exposes capability guards that forbid monetary mutation', () => {
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.mayPostJournal, false);
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.mayMintMoonRey, false);
    assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.financialReservationsSeparate, true);
  });

  it('scenario A — discovers multiple GPU providers', () => {
    const { discovery, reservationEngine } = engine();
    const offers = ['offer_a', 'offer_b'].map((id, idx) =>
      fixtureGpuOffer({
        offerId: id,
        operatorRef: `provider:${idx}`,
        quantity: '500',
        gpuModel: idx === 0 ? 'H100' : 'A100',
        priceMinor: idx === 0 ? '2500000' : '1800000',
        windowStart: '2026-12-01T00:00:00.000Z',
        windowEnd: '2026-12-31T00:00:00.000Z',
      }),
    );
    for (const offer of offers) {
      assert.equal(reservationEngine.registerOffer(offer).ok, true);
    }
    const found = discovery.discover({
      resourceClassification: 'COMPUTE_GPU',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-10T00:00:00.000Z',
      nowUtc: FIXTURE_NOW,
    });
    assert.equal(found.length, 2);
  });

  it('scenario B — does not compare unlike GPU models as identical units', () => {
    const h100 = fixtureGpuOffer({
      offerId: 'b_h100',
      operatorRef: 'p1',
      quantity: '100',
      gpuModel: 'H100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    const a100 = fixtureGpuOffer({
      offerId: 'b_a100',
      operatorRef: 'p2',
      quantity: '100',
      gpuModel: 'A100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    assert.equal(offersComparable(h100, a100), false);
    assert.notEqual(
      normalizeOfferForComparison(h100).comparableUnit,
      normalizeOfferForComparison(a100).comparableUnit,
    );
  });

  it('scenario C — provider confirms 100 GPU-hour reservation', async () => {
    const { reservationEngine } = engine();
    const offer = fixtureGpuOffer({
      offerId: 'c_offer',
      operatorRef: 'provider:approved',
      quantity: '200',
      gpuModel: 'H100',
      priceMinor: '1000000',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    reservationEngine.registerOffer(offer);
    const res = await reservationEngine.requestReservation({
      offer,
      quantity: '100',
      principalRef: 'enterprise:acme',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:treasury',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(res.ok, true);
    assert.equal(res.value?.reservationStatus, 'CONFIRMED');
    assert.ok(res.value?.providerConfirmationRef);
  });

  it('scenario D — concurrent reservations cannot silently overallocate', async () => {
    const { reservationEngine } = engine();
    const offer = fixtureGpuOffer({
      offerId: 'd_offer',
      operatorRef: 'provider:contended',
      quantity: '100',
      gpuModel: 'H100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    reservationEngine.registerOffer(offer);
    const first = await reservationEngine.requestReservation({
      offer,
      quantity: '60',
      principalRef: 'agent:one',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:a',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(first.ok, true);
    const second = await reservationEngine.requestReservation({
      offer,
      quantity: '50',
      principalRef: 'agent:two',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:b',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(second.ok, false);
    assert.equal(second.code, 'OVERALLOCATION');
  });

  it('scenario E — withdrawn offer refuses reservation', async () => {
    const { reservationEngine } = engine();
    const offer = fixtureGpuOffer({
      offerId: 'e_offer',
      operatorRef: 'provider:withdraw',
      quantity: '50',
      gpuModel: 'H100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    reservationEngine.registerOffer(offer);
    const res = await reservationEngine.requestReservation({
      offer: { ...offer, offerStatus: 'WITHDRAWN' },
      quantity: '10',
      principalRef: 'agent:x',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:x',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'OFFER_WITHDRAWN');
  });

  it('scenario J — mandate enforcement blocks unauthorized agent', async () => {
    const { reservationEngine } = engine();
    const offer = fixtureGpuOffer({
      offerId: 'j_offer',
      operatorRef: 'provider:j',
      quantity: '20',
      gpuModel: 'H100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    reservationEngine.registerOffer(offer);
    const res = await reservationEngine.requestReservation({
      offer,
      quantity: '5',
      principalRef: 'principal:unauthorized',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:denied',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'MANDATE_DENIED');
  });

  it('binds PEI terms and keeps PRISM funding separate from capacity reservation', async () => {
    const { reservationEngine } = engine();
    const offer = fixtureGpuOffer({
      offerId: 'pei_offer',
      operatorRef: 'provider:pei',
      quantity: '20',
      gpuModel: 'H100',
      priceMinor: '1000',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    reservationEngine.registerOffer(offer);
    const prism = new InMemoryPrismFundingReservationPort();
    const funding = await prism.reserveFunding({
      principalRef: 'buyer',
      amountMinor: '1000',
      currency: 'USD',
    });
    assert.equal(funding.separateFromCapacityReservation, true);
    const res = await reservationEngine.requestReservation({
      offer,
      quantity: '5',
      principalRef: 'buyer',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:buyer',
      fundingReservation: funding,
      proofOfEconomicIntentRef: 'pei:test',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(res.ok, true);
    assert.equal(res.value?.requiredFundingReservationRef, funding.fundingReservationId);
    const digest = buildCapacityPeiTermsDigest(res.value!);
    assert.ok(digest.digest.length > 10);
    const agreement = bindCommercialAgreement({
      agreementId: 'agr:test',
      parties: Object.freeze(['buyer', 'provider:pei']),
      reservation: res.value!,
      termsUtf8: 'terms',
      signedAt: FIXTURE_NOW,
      signingSecretUtf8: FIXTURE_SECRET,
    });
    assert.ok(agreement.agreementCommitment);
  });

  it('dashboard captures utilization and provider reliability', async () => {
    const { reservationEngine, store } = engine();
    const offer = fixtureGpuOffer({
      offerId: 'dash_offer',
      operatorRef: 'provider:dash',
      quantity: '100',
      gpuModel: 'H100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    reservationEngine.registerOffer(offer);
    await reservationEngine.requestReservation({
      offer,
      quantity: '40',
      principalRef: 'buyer',
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      mandateRef: 'mandate:buyer',
      nowUtc: FIXTURE_NOW,
      reservationExpiresAt: '2026-12-07T00:00:00.000Z',
    });
    const snapshot = buildCapacityDashboardSnapshot({
      offers: [offer],
      store,
      failureCount: 0,
      capturedAt: FIXTURE_NOW,
    });
    assert.equal(snapshot.confirmedReservationUnits, '40');
    const dashReliability = snapshot.providerReliabilityByOperator['provider:dash'];
    assert.ok(dashReliability !== undefined && dashReliability > 0);
  });

  it('allocation engine ranks qualified offers', () => {
    const offers = [
      fixtureGpuOffer({
        offerId: 'alloc_a',
        operatorRef: 'provider:a',
        quantity: '100',
        gpuModel: 'H100',
        priceMinor: '500',
        windowStart: '2026-12-01T00:00:00.000Z',
        windowEnd: '2026-12-31T00:00:00.000Z',
      }),
    ];
    const picked = selectOptimalCapacityAllocation(offers, {
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      nowUtc: FIXTURE_NOW,
    });
    assert.ok(picked?.offer.offerId === 'alloc_a');
    const evaluator = createEconomicCapacityEvaluationEngine();
    assert.equal(evaluator.evaluate(offers[0]!, {
      windowStart: '2026-12-05T00:00:00.000Z',
      windowEnd: '2026-12-06T00:00:00.000Z',
      nowUtc: FIXTURE_NOW,
    }).qualified, true);
  });

  it('negotiation engine emits NEXUS negotiation turns', () => {
    const negotiation = createNexusAgentNegotiationEngine();
    const offer = fixtureGpuOffer({
      offerId: 'neg',
      operatorRef: 'provider:neg',
      quantity: '10',
      gpuModel: 'H100',
      priceMinor: '100',
      windowStart: '2026-12-01T00:00:00.000Z',
      windowEnd: '2026-12-31T00:00:00.000Z',
    });
    const turn = negotiation.propose({
      correlationId: 'corr:1',
      offer,
      principalRef: 'buyer',
      counterpartyRef: 'provider:neg',
      priceMinor: '90',
      nowUtc: FIXTURE_NOW,
    });
    assert.equal(turn.kind, 'OFFER');
  });

  it('runs bundled simulation scenario registry', () => {
    runProductiveCapacitySimulationScenarios();
  });
});