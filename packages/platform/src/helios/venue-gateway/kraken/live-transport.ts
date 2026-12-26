import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import {
  KrakenTransportError,
  type KrakenCredentialSource,
  type KrakenHttpRequest,
  type KrakenHttpResponse,
  type KrakenTransport,
} from './transport.ts';

/**
 * The live Kraken Spot connection (live capability `helios.venue.kraken_spot`,
 * ADR-0048). The only file allowed to reach api.kraken.com for trading.
 *
 * Construction fails unless the capability is active, and every request
 * re-checks it, so turning the capability off in the deployment stops
 * trading on the next request. Tests never use this class.
 */
export const KRAKEN_LIVE_CAPABILITY = 'helios.venue.kraken_spot' as const;
const KRAKEN_BASE_URL = 'https://api.kraken.com';

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export class LiveKrakenTransport implements KrakenTransport {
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
    assertLiveCapabilityActive('helios.venue.kraken_spot', this.env, this.liveCapabilityOptions);
    this.fetchFn = input.fetchFn ?? (fetch as unknown as FetchLike);
    this.timeoutMs = input.timeoutMs ?? 10_000;
  }

  async send(request: KrakenHttpRequest): Promise<KrakenHttpResponse> {
    assertLiveCapabilityActive('helios.venue.kraken_spot', this.env, this.liveCapabilityOptions);
    if (!request.path.startsWith('/0/public/') && !request.path.startsWith('/0/private/')) {
      throw new KrakenTransportError('NETWORK', `refusing unexpected Kraken path ${request.path}`);
    }
    const query = new URLSearchParams(request.query).toString();
    const url = `${KRAKEN_BASE_URL}${request.path}${query ? `?${query}` : ''}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: request.method,
        headers: { ...request.headers, 'User-Agent': 'SunRey-HELIOS/1' },
        ...(request.method === 'POST' ? { body: request.body } : {}),
        signal: controller.signal,
      });
      return { status: response.status, body: await response.text() };
    } catch (error) {
      if (controller.signal.aborted) throw new KrakenTransportError('TIMEOUT', `Kraken ${request.path} timed out`);
      throw new KrakenTransportError('NETWORK', error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Reads the trade-only key from the deployment's secret environment.
 * Values are read per request and never logged or returned in errors.
 */
export function krakenCredentialsFromEnv(env: LiveCapabilityEnv = process.env): KrakenCredentialSource {
  return {
    keyLabel: 'SUNREY_KRAKEN_API_KEY',
    read() {
      const apiKey = env.SUNREY_KRAKEN_API_KEY?.trim();
      const secretBase64 = env.SUNREY_KRAKEN_API_SECRET?.trim();
      if (!apiKey || !secretBase64) return null;
      return { apiKey, secretBase64 };
    },
  };
}
