export type NexusSovereignInboxClientOptions = {
  readonly baseUrl: string;
  readonly bearerToken?: string;
  readonly fetchFn?: typeof fetch;
};

export class NexusSovereignInboxClient {
  readonly #baseUrl: string;
  readonly #bearerToken: string | undefined;
  readonly #fetch: typeof fetch;

  constructor(options: NexusSovereignInboxClientOptions) {
    this.#baseUrl = options.baseUrl.replace(/\/$/, '');
    this.#bearerToken = options.bearerToken;
    this.#fetch = options.fetchFn ?? fetch;
  }

  async #request(method: string, path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.#bearerToken !== undefined) {
      headers.Authorization = `Bearer ${this.#bearerToken}`;
    }
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
    }
    const response = await this.#fetch(`${this.#baseUrl}${path}`, init);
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