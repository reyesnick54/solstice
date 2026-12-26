import { execFileSync } from 'node:child_process';
import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '../../../../config/src/live-capabilities.ts';
import type { SecretProvider, SecretReference } from '../../../../security/src/secrets.ts';
import type { HttpsInferenceTransport, HttpsTransportRequest, HttpsTransportResult } from '../../transport.ts';
import { classifyHttpsStatus, formatHttpsRequestUrl, httpsFail, httpsOk } from '../../transport.ts';

export const ANTHROPIC_LIVE_CAPABILITY = 'ai.provider.internal_testing' as const;

export type LiveAnthropicInferenceTransportOptions = {
  readonly env?: LiveCapabilityEnv;
  readonly secrets: SecretProvider;
  readonly activationStore?: CapabilityActivationStore;
};

/**
 * Live Anthropic Messages API transport (capability `ai.provider.internal_testing`).
 * Tests inject `FixtureHttpsTransport` instead.
 */
export class LiveAnthropicInferenceTransport implements HttpsInferenceTransport {
  readonly kind = 'HTTPS_INFERENCE_TRANSPORT' as const;
  readonly liveConnectivity = true as const;
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
  private readonly secrets: SecretProvider;

  constructor(options: LiveAnthropicInferenceTransportOptions) {
    this.env = options.env ?? process.env;
    this.liveCapabilityOptions = options.activationStore ? { activationStore: options.activationStore } : undefined;
    assertLiveCapabilityActive('ai.provider.internal_testing', this.env, this.liveCapabilityOptions);
    this.secrets = options.secrets;
  }

  exchange(request: HttpsTransportRequest): HttpsTransportResult {
    assertLiveCapabilityActive('ai.provider.internal_testing', this.env, this.liveCapabilityOptions);
    if (request.scheme !== 'HTTPS' || request.method !== 'POST') {
      return httpsFail('MODEL_POLICY_BLOCKED', 'only HTTPS POST is permitted', false);
    }
    if (request.cancel?.cancelled) {
      return httpsFail('MODEL_CANCELLED', 'request was cancelled before dispatch', false);
    }
    if (request.timeoutMs <= 0) {
      return httpsFail('MODEL_TIMEOUT', 'timeout must be positive', false);
    }
    if (!request.credentialRef) {
      return httpsFail('AUTHORIZATION_REQUIRED', 'Anthropic credential reference is required', false);
    }
    const apiKey = resolveApiKey(this.secrets, request.credentialRef);
    if (!apiKey.ok) {
      return httpsFail('AUTHORIZATION_REQUIRED', 'Anthropic API key could not be resolved', false);
    }

    const url = formatHttpsRequestUrl(request.host, request.path);
    const headerPairs: string[] = [
      'content-type: application/json',
      'anthropic-version: 2023-06-01',
      `x-api-key: ${apiKey.value}`,
      `x-request-id: ${request.correlationId}`,
    ];
    for (const [key, value] of Object.entries(request.headers)) {
      headerPairs.push(`${key}: ${value}`);
    }
    const args = [
      '--silent',
      '--show-error',
      '--request',
      'POST',
      '--max-time',
      String(Math.ceil(request.timeoutMs / 1000)),
      ...headerPairs.flatMap((header) => ['--header', header]),
      '--data-binary',
      JSON.stringify(request.body),
      '--write-out',
      '\n__SUNREY_STATUS:%{http_code}',
      url,
    ];
    const started = Date.now();
    try {
      const output = execFileSync('curl', args, {
        encoding: 'utf8',
        timeout: request.timeoutMs + 250,
        windowsHide: true,
      });
      const marker = '\n__SUNREY_STATUS:';
      const at = output.lastIndexOf(marker);
      const status = Number(output.slice(at + marker.length).trim());
      const bodyText = at >= 0 ? output.slice(0, at) : output;
      const parsed: unknown = JSON.parse(bodyText);
      if (!parsed || typeof parsed !== 'object') {
        return httpsFail('MODEL_OUTPUT_INVALID', 'Anthropic response was not a JSON object', false, status);
      }
      const classified = classifyHttpsStatus(status, parsed as Readonly<Record<string, unknown>>);
      if (!classified.ok) {
        return classified.error;
      }
      return httpsOk(parsed as Readonly<Record<string, unknown>>, Date.now() - started, status);
    } catch (error) {
      if (request.cancel?.cancelled) {
        return httpsFail('MODEL_CANCELLED', 'request was cancelled', false);
      }
      const detail = error instanceof Error ? error.message.toLowerCase() : '';
      return httpsFail(
        detail.includes('timed out') || detail.includes('timeout') ? 'MODEL_TIMEOUT' : 'MODEL_UNAVAILABLE',
        'Anthropic provider request failed',
        true,
      );
    }
  }
}

function resolveApiKey(
  secrets: SecretProvider,
  reference: SecretReference,
): { ok: true; value: string } | { ok: false } {
  const resolved = secrets.resolve(reference);
  if (!resolved.ok) {
    return { ok: false };
  }
  return { ok: true, value: resolved.value.revealUtf8() };
}