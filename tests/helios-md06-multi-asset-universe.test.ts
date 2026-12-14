/**
 * MD06 multi-asset universe — versioned instrument master configuration for HELIOS.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../packages/domain/src/time.ts';
import {
  HELIOS_MULTI_ASSET_UNIVERSE_GROUPS,
  HeliosMultiAssetUniverseImmutableError,
  SP100_CONSTITUENT_SYMBOLS,
  evaluateUniverseInstrumentTradability,
  instrumentsForUniverseGroup,
  seedHeliosProductionMultiAssetUniverse,
} from '../packages/platform/src/helios/market-data/md06-instrument-master/multi-asset-universe/index.ts';
import type { MultiAssetObservationBundle } from '../packages/platform/src/helios/multi-asset/m02/types.ts';
import type { MultiAssetSessionContractRecord } from '../packages/platform/src/helios/multi-asset/m03/types.ts';

const NOW = asUtcInstant('2026-12-14T18:00:00.000Z');

function healthyObservations(): MultiAssetObservationBundle {
  return Object.freeze({
    quote: Object.freeze({
      observationId: 'obs_q',
      providerId: 'fixture',
      sourceId: 'fixture:SPY',
      observedAt: NOW,
      knowableAt: NOW,
      referencePrice: Object.freeze({ minorUnits: '45000', currency: 'USD', scale: 2 }),
      bid: Object.freeze({ minorUnits: '44998', currency: 'USD', scale: 2 }),
      ask: Object.freeze({ minorUnits: '45002', currency: 'USD', scale: 2 }),
      recentVolume: '2000000',
      freshness: 'FRESH',
      qualityState: 'VALID',
      entitlementUsable: true,
      entitlementBlocked: false,
      timestampConsistent: true,
      contradictory: false,
      corroborationCount: 2,
      providerHealth: 'HEALTHY',
    }),
    bars: Object.freeze([]),
    availableBarTimeframes: Object.freeze(['1d']),
    latestObservationTimestamp: NOW,
  });
}

function openSession(): MultiAssetSessionContractRecord {
  return Object.freeze({
    sessionState: 'OPEN',
    contractValidUntil: null,
    liquidityState: 'ADEQUATE',
    volatilityState: 'NORMAL',
    futuresRollState: 'NOT_APPLICABLE',
    executionCapability: 'AVAILABLE',
    routeAvailable: true,
    routeId: 'route_fixture',
  });
}

function closedSession(): MultiAssetSessionContractRecord {
  return Object.freeze({
    ...openSession(),
    sessionState: 'CLOSED',
    routeAvailable: false,
    executionCapability: 'UNAVAILABLE',
  });
}

describe('HELIOS MD06 multi-asset universe', () => {
  it('loads each configured universe group', () => {
    const store = seedHeliosProductionMultiAssetUniverse(NOW);
    const version = store.activeVersion();
    assert.ok(version);
    assert.equal(SP100_CONSTITUENT_SYMBOLS.length, 100);

    for (const group of HELIOS_MULTI_ASSET_UNIVERSE_GROUPS) {
      const members = instrumentsForUniverseGroup(version!, group);
      assert.ok(members.length > 0, `expected members for ${group}`);
      if (group === 'US_LARGE_CAP') {
        assert.equal(members.length, 100);
      }
      if (group === 'CRYPTO') {
        assert.equal(members.length, 10);
      }
    }
  });

  it('marks below-liquidity-floor instruments RESEARCH_ONLY via tradability classifier', () => {
    const store = seedHeliosProductionMultiAssetUniverse(NOW);
    const version = store.activeVersion()!;
    const botz = instrumentsForUniverseGroup(version, 'SECTOR_ETF').find((row) => row.symbol === 'BOTZ');
    assert.ok(botz);

    const decision = evaluateUniverseInstrumentTradability({
      universe: version,
      instrumentId: botz!.instrumentId,
      observations: healthyObservations(),
      sessionContract: openSession(),
      now: NOW,
      averageDailyDollarVolumeMinor: 100_00n,
    });
    assert.ok(decision);
    assert.equal(decision!.tradability, 'RESEARCH_ONLY');
    assert.ok(decision!.reasonCodes.includes('INSTRUMENT_RESEARCH_ONLY'));
  });

  it('returns MARKET_CLOSED when the session calendar reports closed', () => {
    const store = seedHeliosProductionMultiAssetUniverse(NOW);
    const version = store.activeVersion()!;
    const spy = instrumentsForUniverseGroup(version, 'BROAD_ETF').find((row) => row.symbol === 'SPY');
    assert.ok(spy);

    const decision = evaluateUniverseInstrumentTradability({
      universe: version,
      instrumentId: spy!.instrumentId,
      observations: healthyObservations(),
      sessionContract: closedSession(),
      now: NOW,
      averageDailyDollarVolumeMinor: 50_000_000_00n,
    });
    assert.ok(decision);
    assert.equal(decision!.tradability, 'MARKET_CLOSED');
  });

  it('seals universe versions as immutable once used in a decision', () => {
    const store = seedHeliosProductionMultiAssetUniverse(NOW);
    const v1 = store.activeVersion()!;
    const digestBefore = v1.contentDigest;

    store.bindVersionToDecision({
      universeVersion: v1.universeVersion,
      decisionId: 'decision_demo_1',
      sealedAt: NOW,
    });

    const sealed = store.getVersion(v1.universeVersion)!;
    assert.equal(sealed.sealedForDecisions, true);
    assert.equal(sealed.contentDigest, digestBefore);
    assert.ok(sealed.decisionEvidenceRefs.length >= 1);

    assert.throws(
      () =>
        store.bindVersionToDecision({
          universeVersion: v1.universeVersion,
          decisionId: 'decision_demo_2',
          sealedAt: NOW,
        }),
      (error: unknown) => error instanceof HeliosMultiAssetUniverseImmutableError,
    );

    store.publishVersion({
      cryptoVenueLiquidityRank: ['ADA', 'DOT'],
      publishedAt: asUtcInstant('2026-12-15T00:00:00.000Z'),
    });
    const v2 = store.activeVersion()!;
    assert.ok(v2.universeVersion > v1.universeVersion);
    assert.notEqual(v2.contentDigest, digestBefore);
    assert.equal(store.versionEvidence().length >= 1, true);
  });
});