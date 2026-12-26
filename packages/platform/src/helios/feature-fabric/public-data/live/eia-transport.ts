import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

import { EIA_CREDENTIAL_ENV } from '../capability.ts';
import type { EiaSeriesPayload } from '../eia/parse.ts';

const EIA_HOST = 'api.eia.gov';
const EIA_BASE = `https://${EIA_HOST}`;

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export class HeliosEiaLiveTransport {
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
    assertLiveCapabilityActive('helios.data.public', this.env, this.liveCapabilityOptions);
    this.fetchFn = input.fetchFn ?? (fetch as unknown as FetchLike);
    this.timeoutMs = input.timeoutMs ?? 15_000;
  }

  async fetchPetroleumSeries(routePath: string, query: Record<string, string>): Promise<EiaSeriesPayload> {
    assertLiveCapabilityActive('helios.data.public', this.env, this.liveCapabilityOptions);
    const apiKey = this.env[EIA_CREDENTIAL_ENV]?.trim();
    if (!apiKey) {
      throw new Error('EIA API key is not configured');
    }
    const params = new URLSearchParams({ ...query, api_key: apiKey });
    const url = `${EIA_BASE}${routePath}?${params.toString()}`;
    return this.requestJson(url);
  }

  private async requestJson(url: string): Promise<EiaSeriesPayload> {
    const parsed = new URL(url);
    if (parsed.hostname !== EIA_HOST) {
      throw new Error(`refusing unexpected EIA host ${parsed.hostname}`);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': 'SunRey-HELIOS/1' },
        signal: controller.signal,
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`EIA request failed with status ${response.status}`);
      }
      const text = await response.text();
      const key = this.env[EIA_CREDENTIAL_ENV]?.trim();
      if (key && text.includes(key)) {
        throw new Error('EIA response must not echo credentials');
      }
      return JSON.parse(text) as EiaSeriesPayload;
    } finally {
      clearTimeout(timer);
    }
  }
}