import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asCustomerId } from '../../../domain/src/customer.ts';
import { asJurisdiction } from '../../../domain/src/jurisdiction.ts';
import { DomainEventLog } from '../../../events/src/events.ts';
import { SimulatedIdentityAdapter } from '../../../identity/src/simulation.ts';
import { ModelRegistry } from '../../../model-registry/src/registry.ts';
import { createSimulationKeyProvider } from '../../../security/src/simulation.ts';
import { AI_RUNTIME_NOW, s3mRequest } from '../fixtures.ts';
import { AiRuntimeRouter } from '../router.ts';
import { createDefaultAiRuntimePolicy } from '../policy.ts';
import { seedCanonicalAiModels, CANONICAL_S3M_MODEL_ID, CANONICAL_S3M_MODEL_VERSION } from '../registry.ts';
import { requestIdFor } from '../ids.ts';
import {
  capabilityActivationStoreWithActive, runWithLiveCapabilityResolutionOptions, resolveHeliosHostedFallbackPolicy,
  resolveHeliosInferenceRoute,
  s3mBaseUrlConfigured,
} from './hosted-routing.ts';
import { AnthropicAiProvider, ANTHROPIC_PROVIDER_ID } from '../providers/anthropic/provider.ts';
import { S3M_PROVIDER_ID } from '../providers/s3m/normalization.ts';
import { InMemorySecretProvider, secretRef } from '../../../security/src/secrets.ts';
import { FixtureHttpsTransport, httpsOk } from '../transport.ts';
import {
  capabilityActivationStoreWithActive,
  runWithLiveCapabilityResolutionOptions,
} from '@solstice/config';
import { ANTHROPIC_LIVE_CAPABILITY } from '../providers/anthropic/live-transport.ts';

function operator() {
  const clock = new FrozenClock(AI_RUNTIME_NOW);
  const keys = createSimulationKeyProvider({ clock: { now: () => clock.now() } });
  const identity = new SimulatedIdentityAdapter({ clock, keys, events: new DomainEventLog() });
  assert.equal(
    identity.provisionSimulatedActor({
      actorId: 'operator_1',
      jurisdiction: asJurisdiction('GB'),
      identityId: 'id_helios_route_op',
      customerId: asCustomerId('cust_helios_route_op'),
      capabilities: ['VIEW_ACCOUNT'],
    }).ok,
    true,
  );
  const actor = identity.service.resolveActorContext('operator_1');
  if (!actor.ok) {
    throw new Error('actor');
  }
  return actor.value;
}

describe('HELIOS hosted AI routing', () => {
  it('prefers healthy S3M when S3M_BASE_URL is set', () => {
    const env = Object.freeze({
      S3M_BASE_URL: 'https://s3m.internal',
      SUNREY_LIVE_CAPABILITIES: 'ai.provider.internal_testing',
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
      SUNREY_ANTHROPIC_API_KEY: 'test-key',
    });
    assert.equal(s3mBaseUrlConfigured(env), true);
    const route = resolveHeliosInferenceRoute({
      env,
      health: {
        S3M: Object.freeze({
          providerId: S3M_PROVIDER_ID,
          kind: 'S3M',
          healthy: true,
          reason: null,
          checkedAt: AI_RUNTIME_NOW,
          networkEnabled: true,
        }),
        ANTHROPIC: Object.freeze({
          providerId: ANTHROPIC_PROVIDER_ID,
          kind: 'ANTHROPIC',
          healthy: true,
          reason: null,
          checkedAt: AI_RUNTIME_NOW,
          networkEnabled: true,
        }),
      },
    });
    assert.equal(route.ok, true);
    if (route.ok) {
      assert.equal(route.value.providerKind, 'S3M');
    }
  });

  it('routes to hosted provider when S3M is down and capability is active', () => {
    runWithLiveCapabilityResolutionOptions(
      { activationStore: capabilityActivationStoreWithActive(['ai.provider.internal_testing']) },
      () => {
    const env = {
      S3M_BASE_URL: 'https://s3m.internal',
      SUNREY_LIVE_CAPABILITIES: 'ai.provider.internal_testing',
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
      SUNREY_AI_PROVIDER: 'anthropic',
      SUNREY_ANTHROPIC_API_KEY: 'anthropic-test',
    };
    const aiLiveGate = {
      activationStore: capabilityActivationStoreWithActive([ANTHROPIC_LIVE_CAPABILITY]),
    };
    const fallback = resolveHeliosHostedFallbackPolicy(env, aiLiveGate);
    assert.equal(fallback.capabilityActive, true);
    assert.equal(fallback.hostedProvider, 'ANTHROPIC');

    const router = new AiRuntimeRouter();
    const registry = new ModelRegistry();
    seedCanonicalAiModels(registry, operator(), AI_RUNTIME_NOW);
    const decision = router.route({
      request: s3mRequest({
        taskClass: 'MARKET_OPPORTUNITY_RESEARCH',
        dataClass: 'PUBLIC',
        userApprovedExternal: true,
        prompt: 'public macro scan',
      }),
      policy: createDefaultAiRuntimePolicy('S3M_PRIMARY'),
      registry,
      health: Object.freeze({
        S3M: Object.freeze({
          providerId: S3M_PROVIDER_ID,
          kind: 'S3M',
          healthy: false,
          reason: 'down',
          checkedAt: AI_RUNTIME_NOW,
          networkEnabled: false,
        }),
        ANTHROPIC: Object.freeze({
          providerId: ANTHROPIC_PROVIDER_ID,
          kind: 'ANTHROPIC',
          healthy: true,
          reason: null,
          checkedAt: AI_RUNTIME_NOW,
          networkEnabled: true,
          liveConnectivity: false,
        }),
      }),
      heliosHostedFallback: fallback,
    });
    assert.equal(decision.ok, true);
    if (decision.ok) {
      assert.equal(decision.value.primary, 'ANTHROPIC');
    }
      },
    );
  });

  it('fails closed when capability is inactive', () => {
    const env = { SUNREY_AI_PROVIDER: 'anthropic', SUNREY_ANTHROPIC_API_KEY: 'key' };
    const route = resolveHeliosInferenceRoute({
      env,
      health: {
        ANTHROPIC: Object.freeze({
          providerId: ANTHROPIC_PROVIDER_ID,
          kind: 'ANTHROPIC',
          healthy: true,
          reason: null,
          checkedAt: AI_RUNTIME_NOW,
          networkEnabled: true,
        }),
      },
    });
    assert.equal(route.ok, false);
  });

  it('includes Anthropic prompt caching headers on fixture transport', () => {
    const clock = new FrozenClock(AI_RUNTIME_NOW);
    const transport = new FixtureHttpsTransport([
      {
        host: 'api.anthropic.com',
        path: '/v1/messages',
        result: httpsOk({
          content: [{ type: 'text', text: '{"schemaVersion":"sunrey.helios.research-screen.v1","toolIds":[]}' }],
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      },
    ]);
    const secrets = new InMemorySecretProvider('env-var', { SUNREY_ANTHROPIC_API_KEY: 'anthropic-test' });
    const provider = new AnthropicAiProvider({
      clock,
      secrets,
      available: true,
      transport,
      config: {
        env: {
          SUNREY_AI_SCREEN_MODEL: 'claude-3-5-haiku-latest',
          SUNREY_ANTHROPIC_API_KEY: 'anthropic-test',
          ANTHROPIC_BASE_URL: 'https://api.anthropic.com',
        },
      },
    });
    const result = provider.infer({
      requestId: requestIdFor('anthropic:cache'),
      taskClass: 'MARKET_OPPORTUNITY_RESEARCH',
      modelRef: Object.freeze({ modelId: CANONICAL_S3M_MODEL_ID, version: CANONICAL_S3M_MODEL_VERSION }),
      promptHash: 'sha256:test',
      releasedContext: Object.freeze([]),
      systemPolicy: 'fixed system policy',
      purpose: 'MARKET_OPPORTUNITY_RESEARCH',
    });
    assert.equal(result.ok, true);
    assert.equal(transport.observed.length, 1);
    const headers = transport.observed[0]?.headers as Record<string, string>;
    assert.match(headers['anthropic-beta'] ?? '', /prompt-caching/);
    const system = transport.observed[0]?.body.system as readonly Record<string, unknown>[];
    assert.ok(system.some((block) => block.cache_control !== undefined));
  });
});