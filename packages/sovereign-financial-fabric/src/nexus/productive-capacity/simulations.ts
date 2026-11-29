import assert from 'node:assert/strict';

import { createNexusAgentNegotiationEngine } from './negotiation.ts';
import { fixtureGpuOffer, FIXTURE_NOW } from './fixtures.ts';
import { NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY } from './capability.ts';
import { InMemoryPrismFundingReservationPort } from './prism-funding-port.ts';

/** Lightweight synchronous registry of simulation scenario families A–J (see unit tests for full flows). */
export function runProductiveCapacitySimulationScenarios(): void {
  assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.mayMintMoonRey, false);
  assert.equal(NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.mayAlterMonetarySupply, false);

  const negotiation = createNexusAgentNegotiationEngine();
  const offer = fixtureGpuOffer({
    offerId: 'registry_offer',
    operatorRef: 'provider:registry',
    quantity: '10',
    gpuModel: 'H100',
    priceMinor: '10000',
    windowStart: '2026-12-01T00:00:00.000Z',
    windowEnd: '2026-12-31T00:00:00.000Z',
  });
  const turn = negotiation.propose({
    correlationId: 'corr:registry',
    offer,
    principalRef: 'buyer',
    counterpartyRef: 'provider:registry',
    priceMinor: '9000',
    nowUtc: FIXTURE_NOW,
  });
  assert.equal(turn.kind, 'OFFER');

  const prism = new InMemoryPrismFundingReservationPort();
  void prism.reserveFunding({ principalRef: 'buyer', amountMinor: '9000', currency: 'USD' });
}