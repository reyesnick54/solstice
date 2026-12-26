import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

/**
 * Alpaca paper API connection for HELIOS company-treasury desks
 * (live capability `helios.venue.alpaca_paper`, ADR-0048).
 * Tests inject fetch; this class is not used in unit tests without injection.
 */
export const ALPACA_PAPER_CAPABILITY = 'helios.venue.alpaca_paper' as const;
const ALPACA_PAPER_BASE_URL = 'https://paper-api.alpaca.markets';

export type AlpacaHttpRequest = {
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
};

export type AlpacaHttpResponse = {
  readonly status: number;
  readonly body: string;
};

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export class AlpacaPaperTransport {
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
    assertLiveCapabilityActive('helios.venue.alpaca_paper', this.env, this.liveCapabilityOptions);
    this.fetchFn = input.fetchFn ?? (fetch as unknown as FetchLike);
    this.timeoutMs = input.timeoutMs ?? 10_000;
  }

  async send(request: AlpacaHttpRequest): Promise<AlpacaHttpResponse> {
    assertLiveCapabilityActive('helios.venue.alpaca_paper', this.env, this.liveCapabilityOptions);
    if (!request.path.startsWith('/v2/')) {
      throw new Error(`refusing unexpected Alpaca paper path ${request.path}`);
    }
    const url = `${ALPACA_PAPER_BASE_URL}${request.path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: request.method,
        headers: { ...request.headers, 'User-Agent': 'SunRey-HELIOS/1' },
        ...(request.body ? { body: request.body } : {}),
        signal: controller.signal,
      });
      return { status: response.status, body: await response.text() };
    } finally {
      clearTimeout(timer);
    }
  }
}