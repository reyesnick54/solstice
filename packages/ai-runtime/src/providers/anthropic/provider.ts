import type { Clock } from '../../../../config/src/clock.ts';
import { err, ok, type Result } from '../../../../domain/src/result.ts';
import { isLiveCapabilityActive } from '../../../../config/src/live-capabilities.ts';
import type { SecretProvider } from '../../../../security/src/secrets.ts';
import { asAiProviderId } from '../../ids.ts';
import type { AiInferenceProvider } from '../../provider.ts';
import { resolveProviderCredential } from '../../secrets.ts';
import { streamEventsFromResponse, type AiStreamEvent } from '../../streaming.ts';
import { parseStructuredOutput } from '../../structured.ts';
import { FixtureHttpsTransport, type HttpsInferenceTransport } from '../../transport.ts';
import { classifyHttpsStatus } from '../../transport.ts';
import type {
  AiInferenceResponse,
  AiProviderCapabilities,
  AiProviderFailure,
  AiProviderHealth,
  AiProviderMetadata,
  CanonicalProviderRequest,
  AiStructuredOutput,
} from '../../types.ts';
import {
  resolveAnthropicProviderConfig,
  resolveHeliosAnthropicModel,
  type AnthropicConfigInput,
  type AnthropicProviderConfig,
} from './configuration.ts';
import { ANTHROPIC_LIVE_CAPABILITY, LiveAnthropicInferenceTransport } from './live-transport.ts';

export const ANTHROPIC_PROVIDER_ID = asAiProviderId('aip_anthropic');

export type AnthropicAiProviderOptions = {
  readonly clock: Clock;
  readonly config?: AnthropicConfigInput;
  readonly transport?: HttpsInferenceTransport;
  readonly secrets?: SecretProvider | null;
  readonly available?: boolean;
  readonly modelTier?: 'SCREEN' | 'DECIDE';
};

function isClock(value: Clock | AnthropicAiProviderOptions): value is Clock {
  return typeof (value as Clock).now === 'function' && !('clock' in value);
}

export class AnthropicAiProvider implements AiInferenceProvider {
  private readonly clock: Clock;
  private readonly config: AnthropicProviderConfig;
  private readonly transport: HttpsInferenceTransport;
  private readonly secrets: SecretProvider | null;
  private readonly available: boolean;
  private readonly modelTier: 'SCREEN' | 'DECIDE';
  private readonly cancelled = new Set<string>();

  constructor(clockOrOptions: Clock | AnthropicAiProviderOptions) {
    if (isClock(clockOrOptions)) {
      this.clock = clockOrOptions;
      this.config = resolveAnthropicProviderConfig();
      this.transport = new FixtureHttpsTransport();
      this.secrets = null;
      this.available = false;
      this.modelTier = 'SCREEN';
    } else {
      this.clock = clockOrOptions.clock;
      this.config = resolveAnthropicProviderConfig(clockOrOptions.config ?? {});
      this.secrets = clockOrOptions.secrets ?? null;
      this.available = clockOrOptions.available ?? true;
      this.modelTier = clockOrOptions.modelTier ?? 'SCREEN';
      const env = clockOrOptions.config?.env ?? process.env;
      const capabilityActive = isLiveCapabilityActive(ANTHROPIC_LIVE_CAPABILITY, env);
      this.transport = clockOrOptions.transport ??
        (capabilityActive && this.secrets
          ? new LiveAnthropicInferenceTransport({ env, secrets: this.secrets })
          : new FixtureHttpsTransport());
    }
  }

  providerMetadata(): AiProviderMetadata {
    return Object.freeze({
      providerId: ANTHROPIC_PROVIDER_ID,
      kind: 'ANTHROPIC',
      label: 'Anthropic Messages API adapter',
      credentialRef: this.config.credentialRef,
      implemented: true,
    });
  }

  capabilities(): AiProviderCapabilities {
    return Object.freeze({
      kind: 'ANTHROPIC',
      supportsStructuredOutput: true,
      supportsToolIntents: false,
      supportsStreaming: false,
      supportsCancellation: true,
      externalNetwork: true,
      mayReceivePrivateKeys: false,
      mayExecuteFinancialActions: false,
      mayIssueExecutionAuthority: false,
    });
  }

  health(): AiProviderHealth {
    const configured =
      this.config.baseUrl.length > 0 &&
      this.config.messagesPath.length > 0 &&
      resolveHeliosAnthropicModel(this.config, 'SCREEN').length > 0;
    const credentialReady = this.config.credentialRef !== null;
    const healthy = this.available && configured && credentialReady;
    return Object.freeze({
      providerId: ANTHROPIC_PROVIDER_ID,
      kind: 'ANTHROPIC',
      healthy,
      reason: healthy
        ? null
        : !this.available
          ? 'Anthropic provider is not enabled for this runtime'
          : !configured
            ? 'Anthropic endpoint/model configuration is incomplete'
            : 'Anthropic credential is not configured',
      checkedAt: this.clock.now(),
      networkEnabled: this.available,
      liveConnectivity: this.transport.liveConnectivity,
    });
  }

  cancel(requestId: CanonicalProviderRequest['requestId']): boolean {
    this.cancelled.add(requestId);
    return true;
  }

  stream(request: CanonicalProviderRequest): Result<readonly AiStreamEvent[], AiProviderFailure> {
    const inferred = this.infer(request);
    if (!inferred.ok) {
      return inferred;
    }
    return ok(streamEventsFromResponse(request.requestId, inferred.value));
  }

  infer(request: CanonicalProviderRequest): Result<AiInferenceResponse, AiProviderFailure> {
    if (!this.available) {
      return this.fail('PROVIDER_UNAVAILABLE', 'Anthropic provider is not enabled for this runtime');
    }
    if (this.cancelled.has(request.requestId) || request.cancel?.cancelled) {
      return this.fail('MODEL_CANCELLED', 'Anthropic request was cancelled before dispatch');
    }
    const credential = resolveProviderCredential(this.secrets, this.config.credentialRef);
    if (!credential.ok) {
      return Object.freeze({ ...credential, error: { ...credential.error, providerKind: 'ANTHROPIC' as const } });
    }

    let endpoint: URL;
    try {
      endpoint = new URL(this.config.baseUrl);
    } catch {
      return this.fail('MODEL_PROVIDER_ERROR', 'Anthropic base URL is invalid');
    }
    if (endpoint.protocol !== 'https:') {
      return this.fail('MODEL_POLICY_BLOCKED', 'Anthropic provider requires HTTPS');
    }

    const tier = request.purpose === 'MARKET_OPPORTUNITY_RESEARCH' && request.repairAttempt === 2
      ? 'DECIDE'
      : this.modelTier;
    const model = resolveHeliosAnthropicModel(this.config, tier);
    const useBatch = this.config.batchMode && request.purpose === 'MARKET_OPPORTUNITY_RESEARCH';
    const path = useBatch ? this.config.batchPath : this.config.messagesPath;

    const systemBlocks = buildSystemBlocks(request, this.config.promptCachingEnabled);
    const messages = buildMessages(request);
    const body: Record<string, unknown> = {
      model,
      max_tokens: request.maxOutputTokens ?? this.config.maxOutputTokens ?? 1024,
      system: Object.freeze(systemBlocks),
      messages: Object.freeze(messages),
    };
    if (request.responseSchema === 'MARKET_OPPORTUNITY_RESEARCH') {
      body.metadata = Object.freeze({ sunrey_output: 'helios_research_memo_json' });
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    if (this.config.promptCachingEnabled) {
      headers['anthropic-beta'] = 'prompt-caching-2024-07-31';
    }
    if (useBatch) {
      headers['anthropic-beta'] = `${headers['anthropic-beta'] ?? ''},message-batches-2024-09-24`.replace(/^,/, '');
    }

    const transported = this.transport.exchange({
      scheme: 'HTTPS',
      host: endpoint.host,
      path,
      method: 'POST',
      timeoutMs: this.config.timeoutMs,
      correlationId: request.correlationId ?? request.requestId,
      headers: Object.freeze(headers),
      body: Object.freeze(body),
      credentialRef: this.config.credentialRef,
      ...(request.cancel ? { cancel: request.cancel } : {}),
    });

    if (!transported.ok) {
      return err({ ...transported, ok: false, providerKind: 'ANTHROPIC' });
    }
    const status = classifyHttpsStatus(transported.status, transported.body);
    if (!status.ok) {
      return err({
        ok: false,
        code: status.error.code,
        detail: status.error.detail,
        providerKind: 'ANTHROPIC',
      });
    }

    const text = extractAnthropicText(transported.body);
    const structuredCandidate = parseJsonObject(text);
    const structured: Result<AiStructuredOutput, AiProviderFailure> = text
      ? parseStructuredOutput(
          isCanonicalStructuredPayload(structuredCandidate)
            ? structuredCandidate
            : { kind: 'EXPLANATION', text, guaranteedReturn: false },
        )
      : err({
          ok: false,
          code: 'MODEL_OUTPUT_INVALID',
          detail: 'Anthropic response did not contain text output',
          providerKind: 'ANTHROPIC',
        });
    if (!structured.ok) {
      return err({ ...structured.error, providerKind: 'ANTHROPIC' });
    }

    const usage = extractAnthropicUsage(transported.body, transported.latencyMs, useBatch);
    return ok(
      Object.freeze({
        requestId: request.requestId,
        providerId: ANTHROPIC_PROVIDER_ID,
        providerKind: 'ANTHROPIC',
        modelRef: request.modelRef,
        text: structured.value.kind === 'EXPLANATION' ? structured.value.text : text,
        structured: structured.value,
        toolIntents: Object.freeze([]),
        usage,
        grantsExecutionAuthority: false,
      }),
    );
  }

  private fail(code: AiProviderFailure['code'], detail: string): Result<never, AiProviderFailure> {
    return err({ ok: false, code, detail, providerKind: 'ANTHROPIC' });
  }
}

function buildSystemBlocks(
  request: CanonicalProviderRequest,
  cachingEnabled: boolean,
): readonly Readonly<Record<string, unknown>>[] {
  const policy = request.systemPolicy ?? 'SunRey HELIOS public-market research assistant. Advisory only; never execute trades.';
  const instrumentContext =
    request.releasedContext.length > 0
      ? JSON.stringify(request.releasedContext.map((item) => item.payload))
      : null;
  const blocks: Readonly<Record<string, unknown>>[] = [
    cachingEnabled
      ? Object.freeze({
          type: 'text',
          text: policy,
          cache_control: Object.freeze({ type: 'ephemeral' }),
        })
      : Object.freeze({ type: 'text', text: policy }),
  ];
  if (instrumentContext) {
    blocks.push(
      cachingEnabled
        ? Object.freeze({
            type: 'text',
            text: `Instrument context: ${instrumentContext}`,
            cache_control: Object.freeze({ type: 'ephemeral' }),
          })
        : Object.freeze({ type: 'text', text: `Instrument context: ${instrumentContext}` }),
    );
  }
  return Object.freeze(blocks);
}

function buildMessages(request: CanonicalProviderRequest): readonly Readonly<Record<string, unknown>>[] {
  const items: Readonly<Record<string, unknown>>[] = [];
  for (const message of request.messages ?? []) {
    items.push(Object.freeze({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content }));
  }
  if (items.length === 0) {
    items.push(Object.freeze({
      role: 'user',
      content: `Respond with JSON only. Prompt hash: ${request.promptHash}. Purpose: ${request.purpose ?? request.taskClass}`,
    }));
  }
  return Object.freeze(items);
}

function extractAnthropicText(body: Readonly<Record<string, unknown>>): string | null {
  if (!Array.isArray(body.content)) {
    return typeof body.output_text === 'string' ? body.output_text : null;
  }
  const parts: string[] = [];
  for (const block of body.content) {
    if (block && typeof block === 'object') {
      const text = (block as Record<string, unknown>).text;
      if (typeof text === 'string') {
        parts.push(text);
      }
    }
  }
  return parts.length > 0 ? parts.join('') : null;
}

function parseJsonObject(value: string | null): unknown | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  const jsonStart = trimmed.indexOf('{');
  const jsonEnd = trimmed.lastIndexOf('}');
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function extractAnthropicUsage(body: Readonly<Record<string, unknown>>, latencyMs: number, batchMode: boolean) {
  const usage = body.usage && typeof body.usage === 'object' ? (body.usage as Record<string, unknown>) : {};
  const inputTokens = integerOrNull(usage.input_tokens);
  const outputTokens = integerOrNull(usage.output_tokens);
  const cacheRead = integerOrNull(usage.cache_read_input_tokens) ?? 0;
  const cacheCreation = integerOrNull(usage.cache_creation_input_tokens) ?? 0;
  const totalTokens = integerOrNull(usage.total_tokens) ??
    (inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null);
  let estimatedCostMicros: string | null = null;
  if (inputTokens !== null && outputTokens !== null) {
    const baseMicros = (inputTokens + outputTokens) * 3;
    const discounted = batchMode ? Math.trunc(baseMicros / 2) : baseMicros;
    estimatedCostMicros = String(discounted + cacheRead + cacheCreation);
  }
  void cacheRead;
  void cacheCreation;
  return Object.freeze({
    promptTokens: inputTokens,
    completionTokens: outputTokens,
    totalTokens,
    latencyMs,
    estimatedCostMicros,
  });
}

function integerOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function isCanonicalStructuredPayload(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const kind = (value as Record<string, unknown>).kind;
  return kind === 'EXPLANATION' ||
    kind === 'FINANCIAL_PROPOSAL' ||
    kind === 'GROWTH_AGENT_PROPOSAL' ||
    kind === 'MARKET_OPPORTUNITY_RESEARCH';
}