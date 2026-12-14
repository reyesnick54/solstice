import type { SecretReference } from '../../../../security/src/secrets.ts';
import { parseSecretReference } from '../../../../security/src/secrets.ts';
import { secretRefForEnvVar } from '../../env-secrets.ts';

export const ANTHROPIC_DEFAULT_BASE_URL = 'https:' + '//api.anthropic.com';
export const ANTHROPIC_DEFAULT_MESSAGES_PATH = '/v1/messages';
export const ANTHROPIC_DEFAULT_BATCH_PATH = '/v1/messages/batches';
export const ANTHROPIC_DEFAULT_TIMEOUT_MS = 30_000;
export const ANTHROPIC_API_VERSION = '2023-06-01';

export type AnthropicProviderConfig = {
  readonly baseUrl: string;
  readonly messagesPath: string;
  readonly batchPath: string;
  readonly screenModel: string;
  readonly decideModel: string;
  readonly timeoutMs: number;
  readonly maxOutputTokens: number | null;
  readonly credentialRef: SecretReference | null;
  readonly batchMode: boolean;
  readonly promptCachingEnabled: boolean;
};

export type AnthropicConfigInput = {
  readonly baseUrl?: string;
  readonly messagesPath?: string;
  readonly batchPath?: string;
  readonly screenModel?: string;
  readonly decideModel?: string;
  readonly timeoutMs?: number;
  readonly maxOutputTokens?: number | null;
  readonly credentialRef?: string | SecretReference | null;
  readonly batchMode?: boolean;
  readonly promptCachingEnabled?: boolean;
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

function resolveCredentialRef(
  input: AnthropicConfigInput['credentialRef'],
  env: NodeJS.ProcessEnv,
): SecretReference | null {
  if (typeof input === 'object' && input) {
    return input;
  }
  if (typeof input === 'string') {
    const parsed = parseSecretReference(input);
    return parsed.ok ? parsed.value : null;
  }
  if (env.SUNREY_ANTHROPIC_API_KEY?.trim()) {
    return secretRefForEnvVar('SUNREY_ANTHROPIC_API_KEY');
  }
  const legacy = env.ANTHROPIC_CREDENTIAL_REF;
  if (legacy) {
    const parsed = parseSecretReference(legacy);
    return parsed.ok ? parsed.value : null;
  }
  return null;
}

export function resolveAnthropicProviderConfig(input: AnthropicConfigInput = {}): AnthropicProviderConfig {
  const env = input.env ?? {};
  const screenModel = input.screenModel ?? env.SUNREY_AI_SCREEN_MODEL ?? env.ANTHROPIC_SCREEN_MODEL ?? '';
  const decideModel = input.decideModel ?? env.SUNREY_AI_DECIDE_MODEL ?? env.ANTHROPIC_DECIDE_MODEL ?? screenModel;
  return Object.freeze({
    baseUrl: input.baseUrl ?? env.ANTHROPIC_BASE_URL ?? ANTHROPIC_DEFAULT_BASE_URL,
    messagesPath: input.messagesPath ?? env.ANTHROPIC_MESSAGES_PATH ?? ANTHROPIC_DEFAULT_MESSAGES_PATH,
    batchPath: input.batchPath ?? env.ANTHROPIC_BATCH_PATH ?? ANTHROPIC_DEFAULT_BATCH_PATH,
    screenModel,
    decideModel,
    timeoutMs: input.timeoutMs ?? positiveInteger(env.ANTHROPIC_TIMEOUT_MS, ANTHROPIC_DEFAULT_TIMEOUT_MS),
    maxOutputTokens: input.maxOutputTokens ?? optionalPositiveInteger(env.ANTHROPIC_MAX_OUTPUT_TOKENS),
    credentialRef: resolveCredentialRef(input.credentialRef, env),
    batchMode: input.batchMode ?? env.SUNREY_AI_BATCH_MODE === 'true',
    promptCachingEnabled: env.SUNREY_AI_PROMPT_CACHE !== 'false',
  });
}

export function resolveHeliosAnthropicModel(
  config: AnthropicProviderConfig,
  tier: 'SCREEN' | 'DECIDE',
): string {
  return tier === 'DECIDE' ? config.decideModel : config.screenModel;
}