import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { evaluateActivation } from './automated-activation.ts';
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

  const RELEASE_BUILD = { RENDER_GIT_BRANCH: 'main', RENDER_GIT_COMMIT: 'a'.repeat(40) } as const;

  it('a declared capability goes live automatically from a release build with the deployment list and operator', () => {
    const id = 'helios.venue.kraken_spot';
    const request = { SUNREY_LIVE_CAPABILITIES: id, SUNREY_LIVE_AUTHORIZED_BY: 'Nick, 2026-12-20' };
    assert.equal(isLiveCapabilityActive(id, { SUNREY_LIVE_CAPABILITIES: id, ...RELEASE_BUILD }), false);
    assert.equal(isLiveCapabilityActive(id, { ...request, ...RELEASE_BUILD }), true);
    assert.doesNotThrow(() => assertLiveCapabilityActive(id, { ...request, ...RELEASE_BUILD }));
    const resolution = resolveLiveCapabilities({ ...request, ...RELEASE_BUILD });
    assert.equal(resolution.verdicts.length, 1);
    assert.equal(resolution.verdicts[0]?.active, true);
    assert.match(resolution.verdicts[0]?.verdictDigest ?? '', /^[0-9a-f]{64}$/);
    assert.equal(resolution.verdicts[0]?.buildCommit, 'a'.repeat(40));
  });

  it('the deployment list and operator alone do not activate: a release build is required', () => {
    const id = 'helios.venue.kraken_spot';
    const request = { SUNREY_LIVE_CAPABILITIES: id, SUNREY_LIVE_AUTHORIZED_BY: 'Nick' };
    const reason = (env: Record<string, string>) => resolveLiveCapabilities(env).refused[0]?.reason;
    assert.equal(reason(request), 'BUILD_PROVENANCE_NO_PROVENANCE');
    assert.equal(reason({ ...request, RENDER_GIT_BRANCH: 'feature/x', RENDER_GIT_COMMIT: 'a'.repeat(40) }), 'BUILD_PROVENANCE_NOT_RELEASE_BRANCH');
    assert.equal(reason({ ...request, RENDER_GIT_BRANCH: 'main', RENDER_GIT_COMMIT: 'abc123' }), 'BUILD_PROVENANCE_COMMIT_MALFORMED');
    assert.equal(reason({ ...request, ...RELEASE_BUILD, IS_PULL_REQUEST: 'true' }), 'BUILD_PROVENANCE_PULL_REQUEST_PREVIEW');
    // Explicit SUNREY_BUILD_* provenance wins over Render's, so a preview cannot borrow main's name.
    assert.equal(reason({ ...request, ...RELEASE_BUILD, SUNREY_BUILD_BRANCH: 'preview', SUNREY_BUILD_COMMIT: 'b'.repeat(40) }), 'BUILD_PROVENANCE_NOT_RELEASE_BRANCH');
  });

  it('the kill switch turns a capability off whatever else is configured', () => {
    const id = 'helios.venue.kraken_spot';
    const env = { SUNREY_LIVE_CAPABILITIES: `${id},helios.data.market`, SUNREY_LIVE_AUTHORIZED_BY: 'Nick', ...RELEASE_BUILD };
    assert.equal(isLiveCapabilityActive(id, { ...env, SUNREY_LIVE_KILL_SWITCH: id }), false);
    assert.equal(isLiveCapabilityActive('helios.data.market', { ...env, SUNREY_LIVE_KILL_SWITCH: id }), true);
    assert.equal(resolveLiveCapabilities({ ...env, SUNREY_LIVE_KILL_SWITCH: 'ALL' }).active.size, 0);
  });

  it('matches the AUTOMATED_CAPABILITY_ACTIVATION model on every input combination', () => {
    const builds = {
      NONE: {},
      BRANCH: { SUNREY_BUILD_BRANCH: 'feature/x', SUNREY_BUILD_COMMIT: 'd'.repeat(40) },
      MAIN_SHORT_COMMIT: { SUNREY_BUILD_BRANCH: 'main', SUNREY_BUILD_COMMIT: 'd'.repeat(7) },
      MAIN: { SUNREY_BUILD_BRANCH: 'main', SUNREY_BUILD_COMMIT: 'd'.repeat(40) },
    } as const;
    let combinations = 0;
    for (const customer of [false, true])
      for (const licensed of [false, true])
        for (const requested of [false, true])
          for (const operator of [false, true])
            for (const killSwitch of [false, true])
              for (const preview of [false, true])
                for (const [build, buildEnv] of Object.entries(builds)) {
                  const env = { ...buildEnv, ...(killSwitch ? { SUNREY_LIVE_KILL_SWITCH: 'cap.x' } : {}), ...(preview ? { IS_PULL_REQUEST: 'true' } : {}) };
                  const verdict = evaluateActivation({
                    capabilityId: 'cap.x',
                    registryRefusal: customer && !licensed ? 'LICENSE_REQUIRED' : null,
                    requested,
                    operator: operator ? 'Nick' : null,
                    env,
                  });
                  // The model's decision rule (packages/sunrey-chain/src/formal/models/automated-capability-activation.ts).
                  const expected = (!customer || licensed) && requested && operator && !killSwitch && build === 'MAIN' && !preview;
                  assert.equal(verdict.active, expected, JSON.stringify({ customer, licensed, requested, operator, killSwitch, preview, build }));
                  combinations += 1;
                }
    assert.equal(combinations, 256);
  });

  it('customer-money capabilities cannot be switched on without a licence', () => {
    const env = { SUNREY_LIVE_CAPABILITIES: 'customer.payments,customer.custody', SUNREY_LIVE_AUTHORIZED_BY: 'Nick', ...RELEASE_BUILD };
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
      ...RELEASE_BUILD,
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
      ...RELEASE_BUILD,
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
