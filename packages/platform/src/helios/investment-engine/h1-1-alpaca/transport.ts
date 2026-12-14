import type {
  AlpacaAccountSnapshot,
  AlpacaOptionContract,
  AlpacaOptionLifecycleEvent,
  AlpacaOptionOrderRecord,
  AlpacaOptionOrderRequest,
  AlpacaOptionQuote,
} from './types.ts';

export type AlpacaHttpRequest = {
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly path: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: unknown;
};

export type AlpacaHttpResponse = {
  readonly status: number;
  readonly body: unknown;
};

export type AlpacaTransport = {
  readonly listOptionContracts: (input: {
    readonly underlying: string;
    readonly expiryFrom: string;
    readonly expiryTo: string;
    readonly optionType?: 'CALL' | 'PUT';
  }) => Promise<readonly AlpacaOptionContract[]>;
  readonly getOptionQuotes: (input: { readonly contractIds: readonly string[] }) => Promise<readonly AlpacaOptionQuote[]>;
  readonly submitOptionOrder: (request: AlpacaOptionOrderRequest) => Promise<AlpacaOptionOrderRecord>;
  readonly getAccountSnapshot: () => Promise<AlpacaAccountSnapshot>;
  readonly pullOptionLifecycleEvents: (input: {
    readonly since: string;
  }) => Promise<readonly AlpacaOptionLifecycleEvent[]>;
};

export class AlpacaTransportError extends Error {
  readonly code: 'NETWORK' | 'REJECTED' | 'NOT_FOUND';

  constructor(code: AlpacaTransportError['code'], message: string) {
    super(message);
    this.code = code;
    this.name = 'AlpacaTransportError';
  }
}