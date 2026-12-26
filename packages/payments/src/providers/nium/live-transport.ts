import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import {
  NiumTransportError,
  type NiumCredentialSource,
  type NiumHttpRequest,
  type NiumHttpResponse,
  type NiumTransport,
} from './transport.ts';

/**
 * The live Nium connection (live capability `treasury.payouts.nium`, ADR-0048):
 * SunRey Technology Inc. paying its own funds to team members. The only file
 * allowed to reach Nium.
 *
 * Sandbox is the default. Production needs SUNREY_NIUM_ENVIRONMENT=production
 * as well as the capability. Every request re-checks the capability.
 * Base URLs are as published in Nium's environments page; confirm the
 * production host with Nium during onboarding.
 */
export const NIUM_LIVE_CAPABILITY = 'treasury.payouts.nium' as const;

export const NIUM_BASE_URLS = Object.freeze({
  sandbox: 'https://gateway.nium.com/api',
  production: 'https://api.spend.nium.com/api',
});

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export class LiveNiumTransport implements NiumTransport {
  readonly environment: 'sandbox' | 'production';
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
  private readonly fetchFn: FetchLike;
  private readonly timeoutMs: number;

  constructor(input: {
    readonly env?: LiveCapabilityEnv;
    readonly fetchFn?: FetchLike;
    readonly timeoutMs?: number;
    readonly activationStore?: CapabilityActivationStore;
  } = {}) {
    this.env = input.env ?? process.env;
    this.liveCapabilityOptions = input.activationStore ? { activationStore: input.activationStore } : undefined;
    assertLiveCapabilityActive('treasury.payouts.nium', this.env, this.liveCapabilityOptions);
    this.environment = this.env.SUNREY_NIUM_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
    this.fetchFn = input.fetchFn ?? (fetch as unknown as FetchLike);
    this.timeoutMs = input.timeoutMs ?? 15_000;
  }

  async send(request: NiumHttpRequest): Promise<NiumHttpResponse> {
    assertLiveCapabilityActive('treasury.payouts.nium', this.env, this.liveCapabilityOptions);
    if (!/^\/v[12]\//.test(request.path)) {
      throw new NiumTransportError('NETWORK', `refusing unexpected Nium path ${request.path}`);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(`${NIUM_BASE_URLS[this.environment]}${request.path}`, {
        method: request.method,
        headers: { ...request.headers, 'User-Agent': 'SunRey-Treasury/1' },
        ...(request.method === 'POST' ? { body: request.body } : {}),
        signal: controller.signal,
      });
      return { status: response.status, body: await response.text() };
    } catch (error) {
      if (controller.signal.aborted) throw new NiumTransportError('TIMEOUT', `Nium ${request.path} timed out`);
      throw new NiumTransportError('NETWORK', error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Reads Nium credentials from the deployment's secret environment. */
export function niumCredentialsFromEnv(env: LiveCapabilityEnv = process.env): NiumCredentialSource {
  return {
    read() {
      const apiKey = env.SUNREY_NIUM_API_KEY?.trim();
      const clientHashId = env.SUNREY_NIUM_CLIENT_HASH_ID?.trim();
      const customerHashId = env.SUNREY_NIUM_CUSTOMER_HASH_ID?.trim();
      const walletHashId = env.SUNREY_NIUM_WALLET_HASH_ID?.trim();
      if (!apiKey || !clientHashId || !customerHashId || !walletHashId) return null;
      return { apiKey, clientHashId, customerHashId, walletHashId };
    },
  };
}
