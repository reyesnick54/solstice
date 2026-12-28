/**
 * The only file that contacts open-data publishers. Read-only GET requests to
 * the hosts declared for `world.data.public`, no credentials, no funds.
 */

import { assertLiveCapabilityActive, LIVE_CAPABILITY_REGISTRY, type LiveCapabilityEnv } from '../../../config/src/live-capabilities.ts';

const MAX_BODY_BYTES = 40 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const USER_AGENT = 'SunRey-WorldData/1 (+https://sunrey.xyz; contact rise@sunrey.xyz)';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export class WorldDataLiveTransport {
  readonly #env: LiveCapabilityEnv;
  readonly #fetch: FetchLike;
  readonly #hosts: ReadonlySet<string>;

  constructor(input: { readonly env?: LiveCapabilityEnv; readonly fetchFn?: FetchLike } = {}) {
    this.#env = input.env ?? process.env;
    assertLiveCapabilityActive('world.data.public', this.#env);
    this.#fetch = input.fetchFn ?? ((url, init) => fetch(url, init));
    this.#hosts = new Set(LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'world.data.public')?.networkHosts ?? []);
  }

  async getText(url: string): Promise<string> {
    assertLiveCapabilityActive('world.data.public', this.#env);
    const target = new URL(url);
    if (target.protocol !== 'https:' || !this.#hosts.has(target.hostname)) {
      throw new Error(`host is not on the open-data allowlist: ${target.hostname}`);
    }
    const response = await this.#fetch(target.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      // A redirect could leave the allowlist.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`publisher answered ${response.status}`);
    if (Number(response.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw new Error('response is too large');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += (chunk as Uint8Array).byteLength;
      if (size > MAX_BODY_BYTES) throw new Error('response is too large');
      chunks.push(chunk as Uint8Array);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
}
