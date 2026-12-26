import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import {
  AirwallexTransportError,
  type AirwallexCredentialSource,
  type AirwallexHttpRequest,
  type AirwallexHttpResponse,
  type AirwallexTransport,
} from './transport.ts';

/**
 * The live Airwallex connection (live capability `treasury.payouts.airwallex`,
 * ADR-0048): SunRey Technology Inc. paying its own funds to team members. The
 * only file allowed to reach Airwallex.
 *
 * Sandbox is the default. Production needs SUNREY_AIRWALLEX_ENVIRONMENT=production
 * as well as the capability. Every request re-checks the capability.
 */
export const AIRWALLEX_LIVE_CAPABILITY = 'treasury.payouts.airwallex' as const;

export const AIRWALLEX_BASE_URLS = Object.freeze({
  sandbox: 'https://api.sandbox.airwallex.com',
  production: 'https://api.airwallex.com',
});

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export class LiveAirwallexTransport implements AirwallexTransport {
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
    assertLiveCapabilityActive('treasury.payouts.airwallex', this.env, this.liveCapabilityOptions);
    this.environment = this.env.SUNREY_AIRWALLEX_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
    this.fetchFn = input.fetchFn ?? (fetch as unknown as FetchLike);
    this.timeoutMs = input.timeoutMs ?? 15_000;
  }

  async send(request: AirwallexHttpRequest): Promise<AirwallexHttpResponse> {
    assertLiveCapabilityActive('treasury.payouts.airwallex', this.env, this.liveCapabilityOptions);
    if (!request.path.startsWith('/api/v1/')) {
      throw new AirwallexTransportError('NETWORK', `refusing unexpected Airwallex path ${request.path}`);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(`${AIRWALLEX_BASE_URLS[this.environment]}${request.path}`, {
        method: request.method,
        headers: { ...request.headers, 'User-Agent': 'SunRey-Treasury/1' },
        ...(request.method === 'POST' ? { body: request.body } : {}),
        signal: controller.signal,
      });
      return { status: response.status, body: await response.text() };
    } catch (error) {
      if (controller.signal.aborted) throw new AirwallexTransportError('TIMEOUT', `Airwallex ${request.path.split('?')[0]} timed out`);
      throw new AirwallexTransportError('NETWORK', error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Reads Airwallex credentials from the deployment's secret environment. */
export function airwallexCredentialsFromEnv(env: LiveCapabilityEnv = process.env): AirwallexCredentialSource {
  return {
    read() {
      const clientId = env.SUNREY_AIRWALLEX_CLIENT_ID?.trim();
      const apiKey = env.SUNREY_AIRWALLEX_API_KEY?.trim();
      if (!clientId || !apiKey) return null;
      const loginAs = env.SUNREY_AIRWALLEX_LOGIN_AS?.trim();
      return { clientId, apiKey, loginAs: loginAs && loginAs.length > 0 ? loginAs : null };
    },
  };
}
