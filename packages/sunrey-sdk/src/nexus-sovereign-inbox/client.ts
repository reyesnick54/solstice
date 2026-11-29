export type NexusSovereignInboxClientOptions = {
  readonly baseUrl: string;
  readonly bearerToken?: string;
  readonly fetchFn?: typeof fetch;
};

export class NexusSovereignInboxClient {
  readonly #baseUrl: string;
  readonly #bearerToken?: string;
  readonly #fetch: typeof fetch;

  constructor(options: NexusSovereignInboxClientOptions) {
    this.#baseUrl = options.baseUrl.replace(/\/$/, '');
    this.#bearerToken = options.bearerToken;
    this.#fetch = options.fetchFn ?? fetch;
  }

  async #request(method: string, path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.#bearerToken) {
      headers.Authorization = `Bearer ${this.#bearerToken}`;
    }
    const response = await this.#fetch(`${this.#baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  capabilities(): Promise<unknown> {
    return this.#request('GET', '/api/v1/nexus/inbox/capabilities');
  }

  createInbox(input: {
    readonly inboxId: string;
    readonly deviceRef: string;
    readonly environment: string;
    readonly verificationToken: string;
  }): Promise<unknown> {
    return this.#request('POST', '/api/v1/nexus/inbox', input);
  }

  getInbox(inboxId: string): Promise<unknown> {
    return this.#request('GET', `/api/v1/nexus/inbox/${encodeURIComponent(inboxId)}`);
  }

  syncInbox(
    inboxId: string,
    input: { readonly deviceRef: string; readonly priorCheckpoint: number },
  ): Promise<unknown> {
    return this.#request('POST', `/api/v1/nexus/inbox/${encodeURIComponent(inboxId)}/sync`, input);
  }

  demoScenarios(): Promise<unknown> {
    return this.#request('GET', '/api/v1/nexus/inbox/demo/scenarios');
  }
}