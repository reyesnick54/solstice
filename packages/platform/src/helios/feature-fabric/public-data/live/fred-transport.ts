import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

import { FRED_CREDENTIAL_ENV } from '../capability.ts';
import type { FredObservationsPayload } from '../fred/parse.ts';

const FRED_HOST = 'api.stlouisfed.org';
const FRED_BASE = `https://${FRED_HOST}`;

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export class HeliosFredLiveTransport {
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

  async fetchSeriesObservations(seriesId: string, limit = 120): Promise<FredObservationsPayload> {
    assertLiveCapabilityActive('helios.data.public', this.env, this.liveCapabilityOptions);
    const apiKey = this.env[FRED_CREDENTIAL_ENV]?.trim();
    if (!apiKey) {
      throw new Error('FRED API key is not configured');
    }
    const params = new URLSearchParams({
      series_id: seriesId,
      api_key: apiKey,
      file_type: 'json',
      sort_order: 'desc',
      limit: String(limit),
    });
    const url = `${FRED_BASE}/fred/series/observations?${params.toString()}`;
    return this.requestJson(url);
  }

  private async requestJson(url: string): Promise<FredObservationsPayload> {
    const parsed = new URL(url);
    if (parsed.hostname !== FRED_HOST) {
      throw new Error(`refusing unexpected FRED host ${parsed.hostname}`);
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
        throw new Error(`FRED request failed with status ${response.status}`);
      }
      const text = await response.text();
      if (text.includes(apiKeySubstring(this.env))) {
        throw new Error('FRED response must not echo credentials');
      }
      return JSON.parse(text) as FredObservationsPayload;
    } finally {
      clearTimeout(timer);
    }
  }
}

function apiKeySubstring(env: LiveCapabilityEnv): string {
  return env[FRED_CREDENTIAL_ENV]?.trim() ?? '';
}