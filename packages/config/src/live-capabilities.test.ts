import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  assertLiveCapabilityActive,
  isLiveCapabilityActive,
  LIVE_CAPABILITY_REGISTRY,
  resolveLiveCapabilities,
} from './live-capabilities.ts';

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
    assert.equal(isLiveCapabilityActive('helios.venue.kraken_spot', env), true);
    assert.doesNotThrow(() => assertLiveCapabilityActive('helios.venue.kraken_spot', env));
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

  it('SkyRey capabilities are registered and cannot be activated (Wave 0)', () => {
    const issuance = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'skyrey-cip-mainnet-issuance');
    const trading = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'skyrey-exchange-real-money-trading');
    assert.ok(issuance);
    assert.ok(trading);
    assert.equal(issuance.status, 'LICENSE_REQUIRED');
    assert.equal(trading.status, 'LICENSE_REQUIRED');
    assert.deepEqual(issuance.adapterFiles, []);
    assert.deepEqual(trading.adapterFiles, []);
  });

  it('the JSON mirror used by the deployment check matches the registry', () => {
    const mirror = JSON.parse(
      readFileSync(new URL('../../../docs/architecture/live-capability-registry.json', import.meta.url), 'utf8'),
    ) as { capabilities: unknown };
    assert.deepEqual(mirror.capabilities, JSON.parse(JSON.stringify(LIVE_CAPABILITY_REGISTRY)));
  });
});
