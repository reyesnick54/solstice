import type { SecretReference } from '../../../../security/src/secrets.ts';
import { parseSecretReference } from '../../../../security/src/secrets.ts';
import { secretRefForEnvVar } from '../../env-secrets.ts';

export const XAI_GROK_DEFAULT_BASE_URL = 'https:' + '//api.x.ai';
export const XAI_GROK_DEFAULT_RESPONSES_PATH = '/v1/responses';
export const XAI_GROK_DEFAULT_MODEL = 'grok-4.6';
export const XAI_GROK_DEFAULT_TIMEOUT_MS = 30_000;

export type XaiGrokReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh';

export type XaiGrokProviderConfig = {
  readonly baseUrl: string;
  readonly responsesPath: string;
  readonly model: string;
  readonly timeoutMs: number;
  readonly maxOutputTokens: number | null;
  readonly reasoningEffort: XaiGrokReasoningEffort | null;
  readonly credentialRef: SecretReference | null;
  readonly externalPreviewEnabled: boolean;
  readonly webSearchEnabled: boolean;
  readonly xSearchEnabled: boolean;
};

export type XaiGrokConfigInput = {
  readonly baseUrl?: string;
  readonly responsesPath?: string;
  readonly model?: string;
  readonly timeoutMs?: number;
  readonly maxOutputTokens?: number | null;
  readonly reasoningEffort?: XaiGrokReasoningEffort | null;
  readonly credentialRef?: string | SecretReference | null;
  readonly env?: NodeJS.ProcessEnv;
};

function positiveInteger(value: string | undefined, fallback: number): number {
  if (!value || !/^[1-9][0-9]*$/.test(value)) {
    return fallback;
  }
  return Number(value);
}

function optionalPositiveInteger(value: string | undefined): number | null {
  if (!value || !/^[1-9][0-9]*$/.test(value)) {
    return null;
  }
  return Number(value);
}

function optionalReasoningEffort(value: string | undefined): XaiGrokReasoningEffort | null {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh'
    ? value
    : null;
}

function resolveCredentialRef(
  input: XaiGrokConfigInput['credentialRef'],
  env: NodeJS.ProcessEnv,
): SecretReference | null {
  if (typeof input === 'object' && input) {
    return input;
  }
  if (typeof input === 'string') {
    const parsed = parseSecretReference(input);
    return parsed.ok ? parsed.value : null;
  }
  if (env.SUNREY_XAI_API_KEY?.trim()) {
    return secretRefForEnvVar('SUNREY_XAI_API_KEY');
  }
  const raw = env.XAI_CREDENTIAL_REF;
  if (raw) {
    const parsed = parseSecretReference(raw);
    return parsed.ok ? parsed.value : null;
  }
  return null;
}

export function resolveXaiGrokProviderConfig(input: XaiGrokConfigInput = {}): XaiGrokProviderConfig {
  const env = input.env ?? {};
  const model = input.model ?? resolveHeliosXaiModel(env, 'SCREEN');
  return Object.freeze({
    baseUrl: input.baseUrl ?? env.XAI_BASE_URL ?? XAI_GROK_DEFAULT_BASE_URL,
    responsesPath: input.responsesPath ?? env.XAI_RESPONSES_PATH ?? XAI_GROK_DEFAULT_RESPONSES_PATH,
    model,
    timeoutMs: input.timeoutMs ?? positiveInteger(env.XAI_TIMEOUT_MS, XAI_GROK_DEFAULT_TIMEOUT_MS),
    maxOutputTokens: input.maxOutputTokens ?? optionalPositiveInteger(env.XAI_MAX_OUTPUT_TOKENS),
    reasoningEffort: input.reasoningEffort ?? optionalReasoningEffort(env.XAI_REASONING_EFFORT),
    credentialRef: resolveCredentialRef(input.credentialRef, env),
    externalPreviewEnabled:
      env.SUNREY_EXTERNAL_AI_PREVIEW_ENABLED === 'true' || env.SUNREY_AI_PROVIDER === 'xai',
    webSearchEnabled: env.XAI_WEB_SEARCH_ENABLED === 'true',
    xSearchEnabled: env.XAI_X_SEARCH_ENABLED === 'true',
  });
}

export function resolveHeliosXaiModel(
  env: NodeJS.ProcessEnv,
  tier: 'SCREEN' | 'DECIDE',
): string {
  const screen = env.SUNREY_AI_SCREEN_MODEL?.trim() ?? env.XAI_MODEL?.trim() ?? XAI_GROK_DEFAULT_MODEL;
  const decide = env.SUNREY_AI_DECIDE_MODEL?.trim() ?? screen;
  return tier === 'DECIDE' ? decide : screen;
}

