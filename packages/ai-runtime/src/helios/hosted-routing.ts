import {
  isLiveCapabilityActive,
  type CapabilityActivationStore,
  type ResolveLiveCapabilitiesOptions,
} from '../../../config/src/live-capabilities.ts';
import { err, ok, type Result } from '../../../domain/src/result.ts';
import type { AiProviderHealth, AiProviderFailure } from '../types.ts';
import type { AiProviderKind } from '../taxonomy.ts';
import { ANTHROPIC_LIVE_CAPABILITY } from '../providers/anthropic/live-transport.ts';

export type HeliosHostedAiProvider = 'anthropic' | 'xai';

export type HeliosHostedFallbackPolicy = {
  readonly enabled: boolean;
  readonly capabilityActive: boolean;
  readonly hostedProvider: AiProviderKind;
};

export function resolveHeliosHostedAiProvider(env: NodeJS.ProcessEnv = process.env): HeliosHostedAiProvider {
  const raw = (env.SUNREY_AI_PROVIDER ?? 'anthropic').trim().toLowerCase();
  return raw === 'xai' ? 'xai' : 'anthropic';
}

export function resolveHeliosHostedProviderKind(env: NodeJS.ProcessEnv = process.env): AiProviderKind {
  return resolveHeliosHostedAiProvider(env) === 'xai' ? 'XAI_GROK' : 'ANTHROPIC';
}

export function s3mBaseUrlConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.S3M_BASE_URL ?? '').trim().length > 0;
}

export function resolveHeliosHostedFallbackPolicy(
  env: NodeJS.ProcessEnv = process.env,
  options?: ResolveLiveCapabilitiesOptions,
): HeliosHostedFallbackPolicy {
  const capabilityActive = isLiveCapabilityActive(ANTHROPIC_LIVE_CAPABILITY, env, options);
  return Object.freeze({
    enabled: true,
    capabilityActive,
    hostedProvider: resolveHeliosHostedProviderKind(env),
  });
}

export type HeliosInferenceRouteInput = {
  readonly env?: NodeJS.ProcessEnv;
  readonly activationStore?: CapabilityActivationStore;
  readonly health: Readonly<Partial<Record<AiProviderKind, AiProviderHealth>>>;
};

export type HeliosInferenceRoute = {
  readonly providerKind: AiProviderKind;
  readonly reason: string;
};

export function resolveHeliosInferenceRoute(
  input: HeliosInferenceRouteInput,
): Result<HeliosInferenceRoute, AiProviderFailure> {
  const env = input.env ?? process.env;
  const capOpts =
    input.activationStore === undefined ? undefined : { activationStore: input.activationStore };
  const health = input.health;
  const s3mHealth = health.S3M;
  if (s3mBaseUrlConfigured(env) && s3mHealth?.healthy) {
    return ok(Object.freeze({
      providerKind: 'S3M',
      reason: 'S3M_BASE_URL is configured and health check is healthy',
    }));
  }
  const fallback = resolveHeliosHostedFallbackPolicy(env, capOpts);
  if (!fallback.capabilityActive) {
    return err({
      ok: false,
      code: 'PROVIDER_UNAVAILABLE',
      detail: 'hosted AI capability ai.provider.internal_testing is not active',
      providerKind: null,
    });
  }
  const hostedHealth = health[fallback.hostedProvider];
  if (hostedHealth && !hostedHealth.healthy) {
    return err({
      ok: false,
      code: 'PROVIDER_UNHEALTHY',
      detail: hostedHealth.reason ?? `${fallback.hostedProvider} is unhealthy`,
      providerKind: fallback.hostedProvider,
    });
  }
  return ok(Object.freeze({
    providerKind: fallback.hostedProvider,
    reason: s3mBaseUrlConfigured(env)
      ? 'S3M is unavailable; routing to configured hosted provider'
      : 'S3M_BASE_URL is unset; routing to configured hosted provider',
  }));
}