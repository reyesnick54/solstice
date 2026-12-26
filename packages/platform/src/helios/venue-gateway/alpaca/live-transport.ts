import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import {
  AlpacaTransportError,
  type AlpacaCredentialSource,
  type AlpacaHttpRequest,
  type AlpacaHttpResponse,
  type AlpacaTransport,
} from './transport.ts';

export const ALPACA_PAPER_LIVE_CAPABILITY = 'helios.venue.alpaca_paper' as const;
export const ALPACA_LIVE_CAPABILITY = 'helios.venue.alpaca_live' as const;

const PAPER_TRADING_BASE = 'https://paper-api.alpaca.markets';
const LIVE_TRADING_BASE = 'https://api.alpaca.markets';
const DATA_BASE = 'https://data.alpaca.markets';

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export type AlpacaLiveCapabilityId = typeof ALPACA_PAPER_LIVE_CAPABILITY | typeof ALPACA_LIVE_CAPABILITY;

function tradingBaseFor(capabilityId: AlpacaLiveCapabilityId): string {
  return capabilityId === ALPACA_PAPER_LIVE_CAPABILITY ? PAPER_TRADING_BASE : LIVE_TRADING_BASE;
}

/**
 * Live Alpaca trading and market-data connection (`helios.venue.alpaca_live`, ADR-0048).
 * Paper trading uses {@link AlpacaPaperTransport}; this transport also supports paper
 * mode when constructed with `helios.venue.alpaca_paper` for the venue gateway.
 */
export class LiveAlpacaTransport implements AlpacaTransport {
  private readonly capabilityId: AlpacaLiveCapabilityId;
  private readonly tradingBase: string;
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
  private readonly fetchFn: FetchLike;
  private readonly timeoutMs: number;

  constructor(input: {
    readonly capabilityId: AlpacaLiveCapabilityId;
    readonly env?: LiveCapabilityEnv;
    readonly fetchFn?: FetchLike;
    readonly timeoutMs?: number;
    readonly activationStore?: CapabilityActivationStore;
  }) {
    this.capabilityId = input.capabilityId;
    this.env = input.env ?? process.env;
    this.liveCapabilityOptions = input.activationStore ? { activationStore: input.activationStore } : undefined;
    if (input.capabilityId === ALPACA_PAPER_LIVE_CAPABILITY) {
      assertLiveCapabilityActive('helios.venue.alpaca_paper', this.env, this.liveCapabilityOptions);
    } else {
      assertLiveCapabilityActive('helios.venue.alpaca_live', this.env, this.liveCapabilityOptions);
    }
    this.tradingBase = tradingBaseFor(this.capabilityId);
    this.fetchFn = input.fetchFn ?? (fetch as unknown as FetchLike);
    this.timeoutMs = input.timeoutMs ?? 10_000;
  }

  async send(request: AlpacaHttpRequest): Promise<AlpacaHttpResponse> {
    if (this.capabilityId === ALPACA_PAPER_LIVE_CAPABILITY) {
      assertLiveCapabilityActive('helios.venue.alpaca_paper', this.env, this.liveCapabilityOptions);
    } else {
      assertLiveCapabilityActive('helios.venue.alpaca_live', this.env, this.liveCapabilityOptions);
    }
    const base = request.host === 'data' ? DATA_BASE : this.tradingBase;
    if (request.host === 'trading') {
      const other = this.capabilityId === ALPACA_PAPER_LIVE_CAPABILITY ? LIVE_TRADING_BASE : PAPER_TRADING_BASE;
      if (base === other) {
        throw new AlpacaTransportError('NETWORK', `refusing ${this.capabilityId} on the wrong trading host`);
      }
    }
    if (!request.path.startsWith('/v2/') && !request.path.startsWith('/v1beta1/')) {
      throw new AlpacaTransportError('NETWORK', `refusing unexpected Alpaca path ${request.path}`);
    }
    const query = new URLSearchParams(request.query).toString();
    const url = `${base}${request.path}${query ? `?${query}` : ''}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: request.method,
        headers: { ...request.headers, 'User-Agent': 'SunRey-HELIOS/1' },
        ...(request.body.length > 0 ? { body: request.body } : {}),
        signal: controller.signal,
      });
      return { status: response.status, body: await response.text() };
    } catch (error) {
      if (controller.signal.aborted) throw new AlpacaTransportError('TIMEOUT', `Alpaca ${request.path} timed out`);
      throw new AlpacaTransportError('NETWORK', error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(timer);
    }
  }

  /** Exposed for tests: which trading base this transport uses. */
  tradingBaseUrl(): string {
    return this.tradingBase;
  }
}

export function alpacaCredentialsFromEnv(env: LiveCapabilityEnv = process.env): AlpacaCredentialSource {
  return {
    keyLabel: 'SUNREY_ALPACA_API_KEY_ID',
    read() {
      const apiKeyId = env.SUNREY_ALPACA_API_KEY_ID?.trim();
      const apiSecret = env.SUNREY_ALPACA_API_SECRET?.trim();
      if (!apiKeyId || !apiSecret) return null;
      return { apiKeyId, apiSecret };
    },
  };
}

export function alpacaEnvironmentFromEnv(env: LiveCapabilityEnv = process.env): 'paper' | 'live' | null {
  const value = env.SUNREY_ALPACA_ENVIRONMENT?.trim().toLowerCase();
  if (value === 'paper' || value === 'live') return value;
  return null;
}