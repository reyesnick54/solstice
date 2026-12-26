import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

import { SEC_USER_AGENT_ENV } from '../capability.ts';

const SEC_DATA_HOST = 'data.sec.gov';
const SEC_BASE = `https://${SEC_DATA_HOST}`;

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ status: number; text(): Promise<string> }>;

export type SecSubmissionsPayload = Record<string, unknown>;
export type SecCompanyFactsPayload = Record<string, unknown>;

export class HeliosSecEdgarLiveTransport {
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
  private readonly fetchFn: FetchLike;
  private readonly timeoutMs: number;
  private lastRequestMs = 0;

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
    this.timeoutMs = input.timeoutMs ?? 20_000;
  }

  async fetchSubmissions(cik: string): Promise<SecSubmissionsPayload> {
    assertLiveCapabilityActive('helios.data.public', this.env, this.liveCapabilityOptions);
    const padded = cik.replace(/\D/g, '').padStart(10, '0');
    return this.requestJson(`${SEC_BASE}/submissions/CIK${padded}.json`);
  }

  async fetchCompanyFacts(cik: string): Promise<SecCompanyFactsPayload> {
    assertLiveCapabilityActive('helios.data.public', this.env, this.liveCapabilityOptions);
    const padded = cik.replace(/\D/g, '').padStart(10, '0');
    return this.requestJson(`${SEC_BASE}/api/xbrl/companyfacts/CIK${padded}.json`);
  }

  private async throttle(): Promise<void> {
    const minGapMs = 100;
    const now = Date.now();
    const wait = this.lastRequestMs + minGapMs - now;
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    this.lastRequestMs = Date.now();
  }

  private async requestJson(url: string): Promise<Record<string, unknown>> {
    const parsed = new URL(url);
    if (parsed.hostname !== SEC_DATA_HOST) {
      throw new Error(`refusing unexpected SEC host ${parsed.hostname}`);
    }
    const userAgent = this.env[SEC_USER_AGENT_ENV]?.trim();
    if (!userAgent || !userAgent.includes('@')) {
      throw new Error('SEC User-Agent must include a contact email');
    }
    await this.throttle();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': userAgent },
        signal: controller.signal,
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`SEC EDGAR request failed with status ${response.status}`);
      }
      return JSON.parse(await response.text()) as Record<string, unknown>;
    } finally {
      clearTimeout(timer);
    }
  }
}