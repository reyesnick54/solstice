import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  createCapabilityActivationStore,
  type CapabilityActivationRecord,
} from './capability-activation-state-machine.ts';
import {
  assertLiveCapabilityActive,
  isLiveCapabilityActive,
  LIVE_CAPABILITY_REGISTRY,
  resolveLiveCapabilities,
} from './live-capabilities.ts';

function activationStoreWithActive(ids: readonly string[]) {
  const initial: Record<string, CapabilityActivationRecord> = {};
  for (const capabilityId of ids) {
    initial[capabilityId] = Object.freeze({
      capabilityId,
      state: 'ACTIVE',
      evidenceDigests: null,
      proposerId: null,
      approvals: Object.freeze([]),
      scheduledAtUtc: null,
      vetoApproverId: null,
      transitionCount: 0,
    });
  }
  return createCapabilityActivationStore(initial);
}

describe('Live Capability Registry (ADR-0048)', () => {
  it('nothing is live by default', () => {
    const resolution = resolveLiveCapabilities({});
    assert.equal(resolution.active.size, 0);
    assert.equal(isLiveCapabilityActive('helios.venue.kraken_spot', {}), false);
  });

  it('a declared capability goes live only with the deployment list and a named authorizer', () => {
    assert.equal(
      isLiveCapabilityActive('helios.venue.kraken_spot', { SUNREY_LIVE_CAPABILITIES: 'helios.venue.kraken_spot' }),
      false,
    );
    const env = { SUNREY_LIVE_CAPABILITIES: 'helios.venue.kraken_spot', SUNREY_LIVE_AUTHORIZED_BY: 'Nick, 2026-12-20' };
    const store = activationStoreWithActive(['helios.venue.kraken_spot']);
  assert.equal(isLiveCapabilityActive('helios.venue.kraken_spot', env, { activationStore: store }), true);
    assert.doesNotThrow(() =>
      assertLiveCapabilityActive('helios.venue.kraken_spot', env, { activationStore: store }),
    );
    assert.equal(
      isLiveCapabilityActive('helios.venue.kraken_spot', env),
      false,
      'env var alone must not activate without ACTIVE state machine record',
    );
  });

  it('customer-money capabilities cannot be switched on without a licence', () => {
    const env = { SUNREY_LIVE_CAPABILITIES: 'customer.payments,customer.custody', SUNREY_LIVE_AUTHORIZED_BY: 'Nick' };
    const resolution = resolveLiveCapabilities(env);
    assert.equal(resolution.active.size, 0);
    assert.deepEqual(resolution.refused.map((r) => r.reason), ['LICENSE_REQUIRED', 'LICENSE_REQUIRED']);
  });

  it('unregistered capabilities are refused and named', () => {
    const resolution = resolveLiveCapabilities({ SUNREY_LIVE_CAPABILITIES: 'helios.venue.binance', SUNREY_LIVE_AUTHORIZED_BY: 'Nick' });
    assert.deepEqual(resolution.refused, [{ id: 'helios.venue.binance', reason: 'UNREGISTERED' }]);
    assert.throws(() => assertLiveCapabilityActive('helios.venue.binance', { SUNREY_LIVE_AUTHORIZED_BY: 'Nick' }), /not active/);
  });

  it('every customer-funds capability is LICENSE_REQUIRED unless it records a licence', () => {
    for (const capability of LIVE_CAPABILITY_REGISTRY) {
      if (capability.fundsClass === 'CUSTOMER_FUNDS' && !capability.licenseReference) {
        assert.equal(capability.status, 'LICENSE_REQUIRED', capability.id);
      }
    }
  });

  it('SkyRey capabilities are registered and inactive (Wave 0)', () => {
    const skyreyIds = [
      'skyrey-native-asset-mainnet',
      'skyrey-exchange-live-trading',
      'skyrey-custody-live',
      'skyrey-civic-source-connectors',
      'skyrey-integrity-api-paid-access',
      'skyrey-testimony-vault',
    ];
    for (const id of skyreyIds) {
      const row = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === id);
      assert.ok(row, id);
      assert.equal(row.status, 'LICENSE_REQUIRED', id);
      assert.deepEqual(row.adapterFiles, [], id);
    }
    const publicData = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'helios.data.public');
    assert.ok(publicData);
    const civicConnectors = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'skyrey-civic-source-connectors');
    assert.ok(civicConnectors);
    assert.equal(civicConnectors.fundsClass, publicData.fundsClass);
    assert.equal(publicData.status, 'ACTIVATABLE');

    const env = {
      SUNREY_LIVE_CAPABILITIES: skyreyIds.join(','),
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
    };
    const resolution = resolveLiveCapabilities(env);
    assert.equal(resolution.active.size, 0);
    for (const id of skyreyIds) {
      assert.equal(isLiveCapabilityActive(id, env), false);
    }
  });

  it('ReyBeam offline capabilities are registered and cannot be activated (Wave 0)', () => {
    const transfer = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'reybeam-offline-transfer');
    const messaging = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'reybeam-offline-messaging');
    assert.ok(transfer);
    assert.ok(messaging);
    assert.equal(transfer.status, 'LICENSE_REQUIRED');
    assert.equal(messaging.status, 'LICENSE_REQUIRED');
    assert.deepEqual(transfer.adapterFiles, []);
    assert.deepEqual(messaging.adapterFiles, []);

    const env = {
      SUNREY_LIVE_CAPABILITIES: 'reybeam-offline-transfer,reybeam-offline-messaging',
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
    };
    const resolution = resolveLiveCapabilities(env);
    assert.equal(resolution.active.size, 0);
    assert.equal(isLiveCapabilityActive('reybeam-offline-transfer', env), false);
    assert.equal(isLiveCapabilityActive('reybeam-offline-messaging', env), false);
  });

  it('the JSON mirror used by the deployment check matches the registry', () => {
    const mirror = JSON.parse(
      readFileSync(new URL('../../../docs/architecture/live-capability-registry.json', import.meta.url), 'utf8'),
    ) as { capabilities: unknown };
    assert.deepEqual(mirror.capabilities, JSON.parse(JSON.stringify(LIVE_CAPABILITY_REGISTRY)));
  });
});
